using System.Security.Cryptography;
using System.Text;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed class SnapshotService : IDisposable
{
    private readonly object syncRoot = new();
    private DresserMemoryReader? reader;
    private CharacterMemoryReader? characterReader;
    private InventoryMemoryReader? inventoryReader;
    private RetainerMemoryReader? retainerReader;
    private CabinetMemoryReader? cabinetReader;
    private AchievementMemoryReader? achievementReader;
    private readonly RetainerInventoryCache retainerInventoryCache = new();
    private readonly ArmoireCatalogLookup catalogLookup = ArmoireCatalogLookup.LoadDefault();
    private readonly GrowthWeaponCatalogLookup growthWeaponCatalog = GrowthWeaponCatalogLookup.LoadDefault();
    private readonly GameProcessLocator processLocator;
    private int? selectedPid;
    private bool gameProcessFound;
    private string status = "idle";
    private string statusMessage = "本地助手已启动";

    public SnapshotService(GameProcessLocator processLocator, int? initialPid)
    {
        this.processLocator = processLocator;
        selectedPid = initialPid;
    }

    public HelperHealth GetHealth()
    {
        lock (syncRoot)
        {
            EnsureReader();
            return BuildHealth();
        }
    }

    public GameProcessList GetProcesses()
    {
        lock (syncRoot)
        {
            return new GameProcessList(processLocator.ListProcesses(selectedPid));
        }
    }

    public byte[] GetCatalogJson()
    {
        lock (syncRoot)
        {
            return catalogLookup.ReadCatalogJson();
        }
    }

    public HelperProbe GetProbe()
    {
        lock (syncRoot)
        {
            EnsureReader();
            var inventoryResult = SafeReadInventory();
            var retainerResult = SafeReadRetainers();
            var cabinetResult = SafeReadCabinet();
            var characterResult = SafeReadCharacter();
            var achievementResult = SafeReadAchievement();
            retainerInventoryCache.UpdateFromCurrentRetainer(inventoryResult, retainerResult);
            return BuildProbe(characterResult, inventoryResult, retainerResult, cabinetResult, achievementResult);
        }
    }

    public HelperHealth SelectProcess(int pid)
    {
        lock (syncRoot)
        {
            var selection = processLocator.Locate(pid);
            if (selection.Process is null)
            {
                throw new HelperRequestException(
                    selection.Status,
                    selection.StatusMessage,
                    selection.Status == "game_process_not_found" ? 404 : 409);
            }

            selectedPid = pid;
            ResetReader();
            gameProcessFound = true;
            AttachReader(selection.Process);

            return BuildHealth();
        }
    }

    public HelperHealth ClearRetainerCache()
    {
        lock (syncRoot)
        {
            EnsureReader();
            retainerInventoryCache.Clear();
            return BuildHealth();
        }
    }

    public ArmoireSnapshot GetSnapshot()
    {
        lock (syncRoot)
        {
            EnsureReader();

            if (reader is null && inventoryReader is null)
            {
                throw new HelperRequestException(status, statusMessage, 503);
            }

            var items = new List<ArmoireOwnedItem>();
            var characterResult = SafeReadCharacter();
            var inventoryResult = SafeReadInventory();
            var retainerResult = SafeReadRetainers();
            var cabinetResult = SafeReadCabinet();
            retainerInventoryCache.UpdateFromCurrentRetainer(inventoryResult, retainerResult);

            if (cabinetResult is { Loaded: true, Status: "ready" })
            {
                items.AddRange(catalogLookup.ResolveCabinetItems(cabinetResult.CabinetIds)
                    .Select(item => new ArmoireOwnedItem(
                        ItemId: item.ItemId,
                        Hq: false,
                        Quantity: null,
                        Dyes: null,
                        Spiritbond: null,
                        Container: "armoire",
                        ContainerName: "收藏柜",
                        SlotIndex: checked((int)item.CabinetId),
                        InventoryType: 2500,
                        CabinetId: item.CabinetId)));
            }

            if (inventoryResult is not null)
            {
                items.AddRange(inventoryResult.Containers
                    .SelectMany(container => container.Items)
                    .Where(item => item.Container != "retainer" && IsKnownAppearanceItem(item.ItemId))
                    .Select(item => ToOwnedItem(item)));
            }

            items.AddRange(retainerInventoryCache.Entries
                .SelectMany(entry => entry.Items
                    .Where(item => IsKnownAppearanceItem(item.ItemId))
                    .Select(item => ToOwnedItem(
                        item,
                        retainerId: entry.RetainerId.ToString(),
                        retainerName: entry.RetainerName,
                        retainerSlot: entry.Slot))));

            var dresserLoaded = false;
            if (reader is not null)
            {
                var dresserItems = SafeReadDresserItems();
                dresserLoaded = reader.Loaded;
                if (dresserLoaded)
                {
                    items.AddRange(dresserItems
                        .Where(item => IsKnownAppearanceItem(item.ItemId))
                        .Select(item => new ArmoireOwnedItem(
                            ItemId: item.ItemId,
                            Hq: item.Hq,
                            Quantity: null,
                            Dyes: new[] { item.Dye1Id, item.Dye2Id },
                            Spiritbond: null,
                            Container: "glamourDresser",
                            ContainerName: "投影台",
                            SlotIndex: item.SlotIndex)));
                }
            }

            if (items.Count == 0 && reader is not null && !dresserLoaded)
            {
                status = "dresser_not_loaded";
                statusMessage = "投影台数据尚未载入，请先在游戏中打开或刷新投影台";
                throw new HelperRequestException(status, statusMessage, 409);
            }

            status = "ready";
            statusMessage = inventoryResult is null
                ? "投影台数据已读取"
                : "背包探针数据已读取";

            return new ArmoireSnapshot(
                SchemaVersion: ArmoireContracts.SnapshotSchemaVersion,
                Source: "local-helper",
                GeneratedAt: DateTimeOffset.UtcNow.ToString("O"),
                Character: ToCharacter(characterResult),
                Items: items,
                Materials: CollectGrowthWeaponMaterials(inventoryResult),
                AchievementProbe: SafeReadAchievement() is { } achievementProbe
                    ? new ArmoireAchievementProbe(
                        Status: ToContractProbeStatus(achievementProbe.Status),
                        UnlockedAchievementIds: achievementProbe.UnlockedAchievementIds,
                        CapturedAt: achievementProbe.CapturedAt)
                    : null,
                MaterialScan: ToMaterialScan(inventoryResult, retainerResult));
        }
    }

    public void Dispose()
    {
        lock (syncRoot)
        {
            ResetReader();
        }
    }

    private void EnsureReader()
    {
        if (reader is not null)
        {
            return;
        }

        var selection = processLocator.Locate(selectedPid);
        gameProcessFound = selection.Status != "game_process_not_found";
        if (selection.Process is null)
        {
            status = selection.Status;
            statusMessage = selection.StatusMessage;
            return;
        }

        selectedPid = selection.Process.Id;
        AttachReader(selection.Process);
    }

    private void AttachReader(ProcessSnapshot process)
    {
        try
        {
            reader = new DresserMemoryReader(process);
            status = "ready";
            statusMessage = "投影台读取器已就绪";
        }
        catch (NotSupportedException)
        {
            status = "dresser_signature_not_found";
            statusMessage = "当前游戏版本暂时无法定位投影台数据";
        }
        catch
        {
            status = "dresser_unreadable";
            statusMessage = "读取投影台数据失败";
        }

        try
        {
            characterReader = new CharacterMemoryReader(process);
        }
        catch
        {
            characterReader = null;
        }

        try
        {
            inventoryReader = new InventoryMemoryReader(process);
        }
        catch
        {
            inventoryReader = null;
        }

        try
        {
            retainerReader = new RetainerMemoryReader(process);
        }
        catch
        {
            retainerReader = null;
        }

        try
        {
            cabinetReader = new CabinetMemoryReader(process);
        }
        catch
        {
            cabinetReader = null;
        }

        try
        {
            achievementReader = new AchievementMemoryReader(process);
        }
        catch
        {
            achievementReader = null;
        }
    }

    private void ResetReader()
    {
        reader?.Dispose();
        reader = null;
        characterReader?.Dispose();
        characterReader = null;
        inventoryReader?.Dispose();
        inventoryReader = null;
        retainerReader?.Dispose();
        retainerReader = null;
        cabinetReader?.Dispose();
        cabinetReader = null;
        achievementReader?.Dispose();
        achievementReader = null;
        retainerInventoryCache.Clear();
    }

    private HelperHealth BuildHealth()
    {
        var processes = processLocator.ListProcesses(selectedPid);
        var characterResult = SafeReadCharacter();
        var dresserItems = SafeReadDresserItems();
        var dresserLoaded = (reader?.Loaded ?? false) || dresserItems.Count > 0;

        return new HelperHealth(
            Ok: true,
            HelperVersion: ArmoireContracts.HelperVersion,
            Status: status,
            StatusMessage: statusMessage,
            GameProcessFound: gameProcessFound,
            CharacterLocated: characterReader is not null,
            CharacterLoaded: characterResult?.Loaded ?? false,
            CharacterName: characterResult?.Name,
            CharacterWorldId: characterResult?.WorldId,
            CharacterWorld: characterResult?.WorldName,
            DresserLocated: reader is not null,
            DresserLoaded: dresserLoaded,
            CatalogLocated: catalogLookup.HasSource,
            CatalogCabinetEntryCount: catalogLookup.CabinetEntryCount,
            CabinetLocated: cabinetReader is not null,
            CabinetLoaded: SafeReadCabinet()?.Loaded ?? false,
            InventoryLocated: inventoryReader is not null,
            RetainerManagerLocated: retainerReader is not null,
            CachedRetainerCount: retainerInventoryCache.Count,
            SupportedContainers: BuildSupportedContainers(),
            SelectedPid: selectedPid,
            GameProcessCount: processes.Count);
    }

    private HelperProbe BuildProbe(
        CharacterReadResult? characterResult,
        InventoryReadResult? inventoryResult,
        RetainerReadResult? retainerResult,
        CabinetReadResult? cabinetResult,
        AchievementProbeResult? achievementResult)
    {
        var character = characterResult is null
            ? new CharacterProbeResult(
                Located: characterReader is not null,
                Loaded: false,
                Name: null,
                WorldId: null,
                WorldName: null,
                Status: characterReader is null ? "not_found" : "unreadable")
            : new CharacterProbeResult(
                Located: characterResult.Located,
                Loaded: characterResult.Loaded,
                Name: characterResult.Name,
                WorldId: characterResult.WorldId,
                WorldName: characterResult.WorldName,
                Status: characterResult.Status);

        var cabinet = cabinetResult is null
            ? new CabinetProbeResult(
                Located: false,
                Loaded: false,
                State: null,
                ByteCount: null,
                UnlockedBitCount: 0,
                CatalogLocated: catalogLookup.IsLoaded,
                MappedItemCount: 0,
                Status: cabinetReader is null ? "not_found" : "unreadable")
            : new CabinetProbeResult(
                Located: cabinetResult.Located,
                Loaded: cabinetResult.Loaded,
                State: cabinetResult.State,
                ByteCount: cabinetResult.ByteCount,
                UnlockedBitCount: cabinetResult.UnlockedBitCount,
                CatalogLocated: catalogLookup.IsLoaded,
                MappedItemCount: cabinetResult.Loaded
                    ? catalogLookup.ResolveCabinetItems(cabinetResult.CabinetIds).Count
                    : 0,
                Status: cabinetResult.Status);

        var dresserItems = SafeReadDresserItems();
        var dresserLoaded = reader?.Loaded ?? false;
        var containers = new List<ContainerProbeResult>
        {
            new(
                Key: "glamourDresser",
                Container: "glamourDresser",
                ContainerName: "投影台",
                InventoryType: null,
                Located: reader is not null,
                Loaded: dresserLoaded,
                Size: 800,
                ItemCount: dresserItems.Count,
                Status: reader is null ? "not_found" : (dresserLoaded ? "ready" : "not_loaded"))
        };

        if (inventoryResult is not null)
        {
            containers.AddRange(inventoryResult.Containers.Select(container => new ContainerProbeResult(
                Key: $"{container.Container}:{container.InventoryType}",
                Container: container.Container,
                ContainerName: container.ContainerName,
                InventoryType: container.InventoryType,
                Located: container.Located,
                Loaded: container.Loaded,
                Size: container.Size,
                ItemCount: container.ItemCount,
                Status: container.Status)));
        }

        var retainers = retainerResult?.Retainers
            .Select(retainer =>
            {
                var cacheEntry = retainerInventoryCache.Get(retainer.RetainerId);
                return new RetainerProbeResult(
                    Slot: retainer.Slot,
                    RetainerId: retainer.RetainerId,
                    Name: retainer.Name,
                    JobId: retainer.JobId,
                    Level: retainer.Level,
                    ItemCount: retainer.ItemCount,
                    MarketItemCount: retainer.MarketItemCount,
                    Available: retainer.Available,
                    VentureId: retainer.VentureId,
                    VentureComplete: retainer.VentureComplete,
                    IsActive: retainer.IsActive,
                    InventoryCached: cacheEntry is not null,
                    CachedItemCount: cacheEntry?.Items.Count ?? 0,
                    CachedAt: cacheEntry?.UpdatedAt.ToString("O"));
            })
            .ToArray() ?? Array.Empty<RetainerProbeResult>();

        var retainerCaches = retainerInventoryCache.Entries
            .Select(entry => new RetainerCacheProbeResult(
                RetainerId: entry.RetainerId.ToString(),
                RetainerName: entry.RetainerName,
                Slot: entry.Slot,
                ItemCount: entry.Items.Count,
                UpdatedAt: entry.UpdatedAt.ToString("O")))
            .ToArray();

        var snapshotContentHash = BuildSnapshotContentHash(dresserItems, cabinetResult, inventoryResult, achievementResult);

        return new HelperProbe(
            Ok: true,
            HelperVersion: ArmoireContracts.HelperVersion,
            GameProcessFound: gameProcessFound,
            SelectedPid: selectedPid,
            SnapshotContentHash: snapshotContentHash,
            Character: character,
            DresserLocated: reader is not null,
            DresserLoaded: reader?.Loaded ?? false,
            Cabinet: cabinet,
            InventoryLocated: inventoryReader is not null,
            RetainerManagerLocated: retainerReader is not null,
            InventoryContainerTableLocated: inventoryResult?.ContainerTableLocated ?? false,
            Retainers: retainers,
            RetainerCaches: retainerCaches,
            Containers: containers,
            Achievement: achievementResult);
    }

    private string BuildSnapshotContentHash(
        IReadOnlyList<DresserItem> dresserItems,
        CabinetReadResult? cabinetResult,
        InventoryReadResult? inventoryResult,
        AchievementProbeResult? achievementResult)
    {
        var builder = new StringBuilder();
        builder.AppendLine("nsarmoire-probe-content-v1");

        foreach (var item in dresserItems.OrderBy(item => item.SlotIndex))
        {
            builder.Append("D|")
                .Append(item.SlotIndex).Append('|')
                .Append(item.ItemId).Append('|')
                .Append(item.Hq ? 1 : 0).Append('|')
                .Append(item.Dye1Id).Append('|')
                .Append(item.Dye2Id).AppendLine();
        }

        if (cabinetResult is { Loaded: true, Status: "ready" })
        {
            foreach (var cabinetId in cabinetResult.CabinetIds.OrderBy(id => id))
            {
                builder.Append("C|").Append(cabinetId).AppendLine();
            }
        }

        if (inventoryResult is not null)
        {
            foreach (var item in inventoryResult.Containers
                .SelectMany(container => container.Items)
                .Where(item => item.Container != "retainer" && IsKnownAppearanceItem(item.ItemId))
                .OrderBy(item => item.InventoryType)
                .ThenBy(item => item.SlotIndex)
                .ThenBy(item => item.ItemId))
            {
                AppendInventoryItemHash(builder, "I", item, retainerId: null);
            }
        }

        foreach (var entry in retainerInventoryCache.Entries.OrderBy(entry => entry.RetainerId))
        {
            foreach (var item in entry.Items
                .Where(item => IsKnownAppearanceItem(item.ItemId))
                .OrderBy(item => item.InventoryType)
                .ThenBy(item => item.SlotIndex)
                .ThenBy(item => item.ItemId))
            {
                AppendInventoryItemHash(builder, "R", item, entry.RetainerId.ToString());
            }
        }

        foreach (var material in (CollectGrowthWeaponMaterials(inventoryResult) ?? Array.Empty<ArmoireMaterial>())
            .OrderBy(item => item.RetainerId ?? string.Empty)
            .ThenBy(item => item.InventoryType)
            .ThenBy(item => item.SlotIndex)
            .ThenBy(item => item.ItemId))
        {
            builder.Append("M|")
                .Append(material.RetainerId ?? string.Empty).Append('|')
                .Append(material.InventoryType).Append('|')
                .Append(material.SlotIndex).Append('|')
                .Append(material.ItemId).Append('|')
                .Append(material.Quantity?.ToString() ?? string.Empty).AppendLine();
        }

        if (achievementResult is not null)
        {
            foreach (var achievementId in achievementResult.UnlockedAchievementIds.OrderBy(id => id))
            {
                builder.Append("A|").Append(achievementId).AppendLine();
            }
        }

        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(builder.ToString())))
            .ToLowerInvariant();
    }

    private static void AppendInventoryItemHash(
        StringBuilder builder,
        string prefix,
        InventoryItemRecord item,
        string? retainerId)
    {
        builder.Append(prefix).Append('|')
            .Append(retainerId ?? string.Empty).Append('|')
            .Append(item.InventoryType).Append('|')
            .Append(item.SlotIndex).Append('|')
            .Append(item.ItemId).Append('|')
            .Append(item.Hq ? 1 : 0).Append('|')
            .Append(item.Quantity?.ToString() ?? string.Empty).Append('|')
            .Append(item.Spiritbond).Append('|')
            .Append(string.Join(',', item.Dyes))
            .AppendLine();
    }

    private InventoryReadResult? SafeReadInventory()
    {
        if (inventoryReader is null)
        {
            return null;
        }

        try
        {
            return inventoryReader.Read();
        }
        catch
        {
            return null;
        }
    }

    private CharacterReadResult? SafeReadCharacter()
    {
        if (characterReader is null)
        {
            return null;
        }

        try
        {
            return characterReader.Read();
        }
        catch
        {
            return null;
        }
    }

    private RetainerReadResult? SafeReadRetainers()
    {
        if (retainerReader is null)
        {
            return null;
        }

        try
        {
            return retainerReader.Read();
        }
        catch
        {
            return null;
        }
    }

    private CabinetReadResult? SafeReadCabinet()
    {
        if (cabinetReader is null)
        {
            return null;
        }

        try
        {
            return cabinetReader.Read();
        }
        catch
        {
            return null;
        }
    }

    private AchievementProbeResult? SafeReadAchievement()
    {
        if (achievementReader is null || growthWeaponCatalog.AchievementIds.Count == 0)
        {
            // 没有成长武器目录时不输出成就字段,避免"零解锁"被误判为全部未完成。
            return null;
        }

        try
        {
            return achievementReader.Read(growthWeaponCatalog.AchievementIds);
        }
        catch
        {
            return null;
        }
    }

    private IReadOnlyList<ArmoireMaterial>? CollectGrowthWeaponMaterials(InventoryReadResult? inventoryResult)
    {
        if (growthWeaponCatalog.MaterialItemIds.Count == 0)
        {
            return null;
        }

        var materials = new List<ArmoireMaterial>();
        if (inventoryResult is not null)
        {
            materials.AddRange(inventoryResult.Containers
                .SelectMany(container => container.Items)
                .Where(item => item.Container != "retainer" && growthWeaponCatalog.IsGrowthWeaponMaterial(item.ItemId))
                .Select(item => ToMaterial(item)));
        }

        materials.AddRange(retainerInventoryCache.Entries
            .SelectMany(entry => entry.Items
                .Where(item => growthWeaponCatalog.IsGrowthWeaponMaterial(item.ItemId))
                .Select(item => ToMaterial(
                    item,
                    retainerId: entry.RetainerId.ToString(),
                    retainerName: entry.RetainerName,
                    retainerSlot: entry.Slot))));

        return materials;
    }

    private static ArmoireMaterial ToMaterial(
        InventoryItemRecord item,
        string? retainerId = null,
        string? retainerName = null,
        int? retainerSlot = null)
    {
        return new ArmoireMaterial(
            ItemId: item.ItemId,
            Quantity: item.Quantity,
            Container: item.Container,
            ContainerName: item.ContainerName,
            SlotIndex: item.SlotIndex,
            InventoryType: item.InventoryType,
            RetainerId: retainerId,
            RetainerName: retainerName,
            RetainerSlot: retainerSlot);
    }

    private IReadOnlyList<DresserItem> SafeReadDresserItems()
    {
        if (reader is null)
        {
            return Array.Empty<DresserItem>();
        }

        try
        {
            return reader.ReadItems();
        }
        catch
        {
            return Array.Empty<DresserItem>();
        }
    }

    private string[] BuildSupportedContainers()
    {
        var containers = new List<string> { "glamourDresser" };
        if (cabinetReader is not null && catalogLookup.IsLoaded)
        {
            containers.Add("armoire");
        }

        if (inventoryReader is null)
        {
            return containers.ToArray();
        }

        containers.AddRange(new[] { "inventory", "armoury", "saddlebag", "retainer" });
        return containers.ToArray();
    }

    private static ArmoireOwnedItem ToOwnedItem(
        InventoryItemRecord item,
        string? retainerId = null,
        string? retainerName = null,
        int? retainerSlot = null)
    {
        return new ArmoireOwnedItem(
            ItemId: item.ItemId,
            Hq: item.Hq,
            Quantity: item.Quantity,
            Dyes: item.Dyes,
            Spiritbond: item.Spiritbond,
            Container: item.Container,
            ContainerName: item.ContainerName,
            SlotIndex: item.SlotIndex,
            InventoryType: item.InventoryType,
            RetainerId: retainerId,
            RetainerName: retainerName,
            RetainerSlot: retainerSlot);
    }

    private bool IsKnownAppearanceItem(uint itemId)
    {
        return catalogLookup.IsKnownAppearanceItemId(itemId);
    }

    private static ArmoireCharacter? ToCharacter(CharacterReadResult? result)
    {
        if (result is not { Loaded: true })
        {
            return null;
        }

        var name = string.IsNullOrWhiteSpace(result.Name) ? null : result.Name;
        var world = string.IsNullOrWhiteSpace(result.WorldName) ? null : result.WorldName;
        if (name is null && world is null)
        {
            return null;
        }

        return new ArmoireCharacter(
            Id: null,
            Name: name,
            World: world,
            DataCenter: null);
    }

    private static string ToContractProbeStatus(string diagnosticStatus)
        => diagnosticStatus switch
        {
            "ready" => "ready",
            "requested" => "partial",
            "not_loaded" => "unavailable",
            _ => "unavailable"
        };

    private static ArmoireMaterialScan? ToMaterialScan(
        InventoryReadResult? inventoryResult,
        RetainerReadResult? retainerResult)
    {
        var scannedContainers = new List<string>();
        var unavailableContainers = new List<string>();

        if (inventoryResult is not null)
        {
            foreach (var container in inventoryResult.Containers)
            {
                if (!container.Located)
                {
                    continue;
                }
                var containerKind = container.Container;
                if (string.IsNullOrWhiteSpace(containerKind))
                {
                    continue;
                }
                if (container.Loaded)
                {
                    if (!scannedContainers.Contains(containerKind))
                    {
                        scannedContainers.Add(containerKind);
                    }
                }
                else if (!unavailableContainers.Contains(containerKind))
                {
                    unavailableContainers.Add(containerKind);
                }
            }
        }

        if (retainerResult is { Retainers.Count: > 0 } && !scannedContainers.Contains("retainer"))
        {
            scannedContainers.Add("retainer");
        }

        var coverage = retainerResult is null
            ? null
            : new ArmoireRetainerCoverage(
                KnownRetainerCount: retainerResult.Retainers.Count,
                ScannedRetainerCount: retainerResult.Retainers.Count(retainer => retainer.IsActive));

        var status = unavailableContainers.Count > 0
            ? "partial"
            : scannedContainers.Count > 0 ? "ready" : "unavailable";

        return new ArmoireMaterialScan(
            Status: status,
            ScannedContainers: scannedContainers,
            UnavailableContainers: unavailableContainers,
            RetainerCoverage: coverage,
            CapturedAt: DateTimeOffset.UtcNow.ToString("O"));
    }
}

internal sealed class HelperRequestException : Exception
{
    public HelperRequestException(string code, string message, int statusCode)
        : base(message)
    {
        Code = code;
        StatusCode = statusCode;
    }

    public string Code { get; }
    public int StatusCode { get; }
}
