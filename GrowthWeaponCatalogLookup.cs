using System.Text.Json;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed class GrowthWeaponCatalogLookup
{
    public const string CatalogSchemaVersion = "armoire.growthWeaponCatalog.v1";

    // 旧版 nsarmoire.* schema 名；读取时与新版名同时接受。
    public const string LegacyCatalogSchemaVersion = "nsarmoire.growthWeaponCatalog.v1";
    public const string CatalogFileName = "armoire-growth-weapon-catalog.json";

    private GrowthWeaponCatalogLookup(
        IReadOnlySet<uint> achievementIds,
        IReadOnlySet<uint> materialItemIds,
        string? sourcePath,
        string? contentHash)
    {
        AchievementIds = achievementIds;
        MaterialItemIds = materialItemIds;
        SourcePath = sourcePath;
        ContentHash = contentHash;
    }

    public string? SourcePath { get; }
    public string? ContentHash { get; }
    public bool HasSource => SourcePath is not null;
    public bool IsLoaded => AchievementIds.Count > 0 || MaterialItemIds.Count > 0;
    public IReadOnlySet<uint> AchievementIds { get; }
    public IReadOnlySet<uint> MaterialItemIds { get; }

    public static GrowthWeaponCatalogLookup LoadDefault()
    {
        var catalogPath = FindCatalogPath();
        if (catalogPath is null)
        {
            return new GrowthWeaponCatalogLookup(new HashSet<uint>(), new HashSet<uint>(), null, null);
        }

        try
        {
            using var stream = File.OpenRead(catalogPath);
            using var document = JsonDocument.Parse(stream);
            var root = document.RootElement;
            if (!root.TryGetProperty("schemaVersion", out var schemaVersion)
                || (schemaVersion.GetString() != CatalogSchemaVersion
                    && schemaVersion.GetString() != LegacyCatalogSchemaVersion))
            {
                return new GrowthWeaponCatalogLookup(new HashSet<uint>(), new HashSet<uint>(), catalogPath, null);
            }

            var contentHash = root.TryGetProperty("contentHash", out var hashElement)
                ? hashElement.GetString()
                : null;

            var achievementIds = new HashSet<uint>();
            var materialItemIds = new HashSet<uint>();
            if (root.TryGetProperty("series", out var series) && series.ValueKind == JsonValueKind.Array)
            {
                foreach (var seriesEntry in series.EnumerateArray())
                {
                    if (!seriesEntry.TryGetProperty("weaponLines", out var weaponLines)
                        || weaponLines.ValueKind != JsonValueKind.Array)
                    {
                        continue;
                    }

                    foreach (var line in weaponLines.EnumerateArray())
                    {
                        if (!line.TryGetProperty("stages", out var stages)
                            || stages.ValueKind != JsonValueKind.Array)
                        {
                            continue;
                        }

                        foreach (var stage in stages.EnumerateArray())
                        {
                            CollectPositiveIds(stage, "achievementIds", achievementIds);
                            if (stage.TryGetProperty("materials", out var materials)
                                && materials.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var material in materials.EnumerateArray())
                                {
                                    if (material.TryGetProperty("itemId", out var itemIdElement)
                                        && itemIdElement.TryGetUInt32(out var itemId)
                                        && itemId > 0)
                                    {
                                        materialItemIds.Add(itemId);
                                    }
                                }
                            }
                        }
                    }
                }
            }

            return new GrowthWeaponCatalogLookup(achievementIds, materialItemIds, catalogPath, contentHash);
        }
        catch
        {
            return new GrowthWeaponCatalogLookup(new HashSet<uint>(), new HashSet<uint>(), catalogPath, null);
        }
    }

    public bool IsGrowthWeaponMaterial(uint itemId)
    {
        return MaterialItemIds.Contains(itemId);
    }

    private static void CollectPositiveIds(JsonElement parent, string propertyName, HashSet<uint> target)
    {
        if (!parent.TryGetProperty(propertyName, out var ids) || ids.ValueKind != JsonValueKind.Array)
        {
            return;
        }

        foreach (var idElement in ids.EnumerateArray())
        {
            if (idElement.TryGetUInt32(out var id) && id > 0)
            {
                target.Add(id);
            }
        }
    }

    private static string? FindCatalogPath()
    {
        foreach (var root in ArmoireCatalogLookup.EnumerateSearchRoots())
        {
            foreach (var relativePath in new[]
            {
                Path.Combine("web", "public", "data", CatalogFileName),
                Path.Combine("public", "data", CatalogFileName),
                Path.Combine("data", CatalogFileName)
            })
            {
                var candidate = Path.Combine(root, relativePath);
                if (File.Exists(candidate))
                {
                    return candidate;
                }
            }
        }

        return null;
    }
}
