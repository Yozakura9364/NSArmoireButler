namespace NightingaleSilence.NSArmoire.Helper;

/// <summary>
/// Reads the achievement completion bitset from the game client (ffxiv_dx11).
///
/// Layout (FFXIVClientStructs 15.0.3.0, Client::Game::UI::Achievement):
///   0x08  AchievementState State        (0 = Invalid, 1 = Requested, 2 = Loaded)
///   0x0C  FixedSizeArray510<byte> _completedAchievements  (achievement id -> bit)
///
/// The client only loads achievement data after the player opens the
/// achievement menu (State becomes Loaded). Before that the bitset is
/// meaningless, so callers must treat any non-Loaded state as "not loaded".
///
/// Privacy: this reader only touches the achievement struct (State byte +
/// bitset + 4-byte struct header). It never reads character name, world,
/// inventory, or any other unrelated memory.
/// </summary>
internal sealed class AchievementMemoryReader : IDisposable
{
    // Instance(): 48 8D 0D [disp32] E8 <call> 04 30 FF C3
    // The disp32 (relative to the end of the lea) points at the static
    // Achievement instance. Offset 3 is the first wildcard (disp32).
    private static readonly byte?[] InstanceSignature =
    {
        0x48, 0x8D, 0x0D, null, null, null, null, 0xE8, null, null, null, null, 0x04, 0x30, 0xFF, 0xC3
    };

    private const int StateOffset = 0x08;
    private const int CompletedBitsetOffset = 0x0C;
    private const int CompletedBitsetSize = 510;

    private readonly IntPtr processHandle;
    private readonly IntPtr achievementAddress;

    public AchievementMemoryReader(ProcessSnapshot process)
    {
        processHandle = WinApi.OpenProcess(WinApi.ProcessVmRead, false, (uint)process.Id);
        if (processHandle == IntPtr.Zero)
        {
            throw new InvalidOperationException("访问游戏进程失败");
        }

        var textSection = LocateTextSection(process.MainModuleBaseAddress);
        if (textSection.Address == IntPtr.Zero || textSection.Size == 0)
        {
            throw new NotSupportedException("定位游戏代码区失败");
        }

        var section = new byte[textSection.Size];
        if (!WinApi.ReadProcessMemory(processHandle, textSection.Address, section, section.Length, IntPtr.Zero))
        {
            throw new InvalidOperationException("读取游戏代码区失败");
        }

        achievementAddress = LocateStaticAddress(textSection.Address, section, InstanceSignature);
        if (achievementAddress == IntPtr.Zero)
        {
            throw new NotSupportedException("定位成就实例失败(签名不匹配,可能游戏版本不支持)");
        }
    }

    /// <summary>
    /// Reads the achievement completion state for the given achievement ids.
    /// Returns the probe result; never throws for game-side issues.
    /// </summary>
    public AchievementProbeResult Read(IReadOnlySet<uint> targetIds)
    {
        // struct header: state byte + 4-byte alignment padding
        var buffer = new byte[CompletedBitsetOffset + CompletedBitsetSize];
        if (!WinApi.ReadProcessMemory(processHandle, achievementAddress, buffer, buffer.Length, IntPtr.Zero))
        {
            return new AchievementProbeResult(
                Status: "unreadable",
                State: null,
                UnlockedAchievementIds: Array.Empty<uint>(),
                CapturedAt: DateTimeOffset.Now.ToString("O"));
        }

        var state = buffer[StateOffset];
        if (state != (byte)AchievementState.Loaded)
        {
            return new AchievementProbeResult(
                Status: state == (byte)AchievementState.Requested ? "requested" : "not_loaded",
                State: state,
                UnlockedAchievementIds: Array.Empty<uint>(),
                CapturedAt: DateTimeOffset.Now.ToString("O"));
        }

        var unlocked = new List<uint>();
        foreach (var id in targetIds)
        {
            if (IsBitSet(buffer, CompletedBitsetOffset, (int)id))
            {
                unlocked.Add(id);
            }
        }

        return new AchievementProbeResult(
            Status: "ready",
            State: state,
            UnlockedAchievementIds: unlocked,
            CapturedAt: DateTimeOffset.Now.ToString("O"));
    }

    public void Dispose()
    {
        if (processHandle != IntPtr.Zero)
        {
            WinApi.CloseHandle(processHandle);
        }
    }

    private static bool IsBitSet(byte[] bitset, int baseOffset, int bitIndex)
    {
        if (bitIndex < 0)
        {
            return false;
        }

        var byteIndex = bitIndex / 8;
        if (byteIndex >= CompletedBitsetSize)
        {
            return false;
        }

        var mask = (byte)(1 << (bitIndex % 8));
        return (bitset[baseOffset + byteIndex] & mask) != 0;
    }

    private static IntPtr LocateStaticAddress(IntPtr textSectionAddress, byte[] section, byte?[] signature)
    {
        for (var index = 0; index < section.Length - signature.Length; index++)
        {
            for (var sigIndex = 0; sigIndex < signature.Length; sigIndex++)
            {
                if (signature[sigIndex] is { } expected && section[index + sigIndex] != expected)
                {
                    goto NextCandidate;
                }
            }

            var targetIndex = Array.IndexOf(signature, null);
            var target = BitConverter.ToInt32(section, index + targetIndex);
            var offset = index + targetIndex + 4 + target;
            return IntPtr.Add(textSectionAddress, offset);

        NextCandidate:
            continue;
        }

        return IntPtr.Zero;
    }

    private (IntPtr Address, int Size) LocateTextSection(IntPtr processBaseAddress)
    {
        var header = new byte[0x800];
        if (!WinApi.ReadProcessMemory(processHandle, processBaseAddress, header, header.Length, IntPtr.Zero))
        {
            return (IntPtr.Zero, 0);
        }

        var headerWords = System.Runtime.InteropServices.MemoryMarshal.Cast<byte, ulong>(header);
        for (var index = 0; index < headerWords.Length - 1; index++)
        {
            if (headerWords[index] != 0x747865742E)
            {
                continue;
            }

            var packed = headerWords[index + 1];
            var sectionOffset = (int)(packed >> 32);
            var sectionSize = (int)(packed & 0xffffffffL);
            return (IntPtr.Add(processBaseAddress, sectionOffset), sectionSize);
        }

        return (IntPtr.Zero, 0);
    }
}

internal enum AchievementState : byte
{
    Invalid = 0,
    Requested = 1,
    Loaded = 2,
}

internal sealed record AchievementProbeResult(
    string Status,
    byte? State,
    IReadOnlyList<uint> UnlockedAchievementIds,
    string CapturedAt);
