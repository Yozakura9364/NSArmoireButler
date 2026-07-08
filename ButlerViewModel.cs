using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed class ButlerViewModel : INotifyPropertyChanged
{
    private static readonly SolidColorBrush SuccessBrush = new(Color.FromRgb(102, 199, 182));
    private static readonly SolidColorBrush WarningBrush = new(Color.FromRgb(240, 168, 71));
    private static readonly SolidColorBrush DangerBrush = new(Color.FromRgb(217, 87, 134));
    private static readonly SolidColorBrush MutedBrush = new(Color.FromRgb(118, 106, 132));
    private static readonly SolidColorBrush InkBrush = new(Color.FromRgb(45, 38, 55));

    private readonly SnapshotService snapshotService;
    private readonly HelperOptions options;
    private readonly DispatcherTimer timer;
    private string overallStatus = "启动中";
    private Brush overallMarkerBrush = WarningBrush;
    private string characterLabel = "等待游戏角色";
    private string endpointLabel;
    private string nextStep = "正在检查游戏进程。";
    private Brush nextStepBrush = MutedBrush;
    private string progressSummary = "基础收纳 0/5 · 雇员 0/0";
    private string retainerHeader = "雇员 0/0";
    private ProcessOption? selectedProcess;

    public ButlerViewModel(SnapshotService snapshotService, HelperOptions options)
    {
        this.snapshotService = snapshotService;
        this.options = options;
        endpointLabel = $"本地接口 http://127.0.0.1:{options.Port}";

        RefreshCommand = new RelayCommand(_ => Refresh());
        RefreshProcessesCommand = new RelayCommand(_ => RefreshProcesses());
        SelectProcessCommand = new RelayCommand(_ => SelectProcess(), _ => SelectedProcess is not null);
        ClearRetainerCacheCommand = new RelayCommand(_ => ClearRetainerCache());
        OpenWebCommand = new RelayCommand(_ => OpenWeb());

        timer = new DispatcherTimer
        {
            Interval = TimeSpan.FromSeconds(2)
        };
        timer.Tick += (_, _) => Refresh();
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    public ObservableCollection<ReadinessItemViewModel> CoreStorageItems { get; } = new();
    public ObservableCollection<ReadinessItemViewModel> RetainerItems { get; } = new();
    public ObservableCollection<ProcessOption> Processes { get; } = new();

    public ICommand RefreshCommand { get; }
    public ICommand RefreshProcessesCommand { get; }
    public ICommand SelectProcessCommand { get; }
    public ICommand ClearRetainerCacheCommand { get; }
    public ICommand OpenWebCommand { get; }

    public string OverallStatus
    {
        get => overallStatus;
        private set => SetField(ref overallStatus, value);
    }

    public Brush OverallMarkerBrush
    {
        get => overallMarkerBrush;
        private set => SetField(ref overallMarkerBrush, value);
    }

    public string CharacterLabel
    {
        get => characterLabel;
        private set => SetField(ref characterLabel, value);
    }

    public string EndpointLabel
    {
        get => endpointLabel;
        private set => SetField(ref endpointLabel, value);
    }

    public string NextStep
    {
        get => nextStep;
        private set => SetField(ref nextStep, value);
    }

    public Brush NextStepBrush
    {
        get => nextStepBrush;
        private set => SetField(ref nextStepBrush, value);
    }

    public string ProgressSummary
    {
        get => progressSummary;
        private set => SetField(ref progressSummary, value);
    }

    public string RetainerHeader
    {
        get => retainerHeader;
        private set => SetField(ref retainerHeader, value);
    }

    public ProcessOption? SelectedProcess
    {
        get => selectedProcess;
        set
        {
            if (SetField(ref selectedProcess, value))
            {
                CommandManager.InvalidateRequerySuggested();
            }
        }
    }

    public void Start()
    {
        RefreshProcesses();
        Refresh();
        timer.Start();
    }

    public void ReportServerError(string message)
    {
        Application.Current.Dispatcher.BeginInvoke(() =>
        {
            OverallStatus = "接口异常";
            OverallMarkerBrush = DangerBrush;
            NextStep = message;
            NextStepBrush = DangerBrush;
        });
    }

    private void Refresh()
    {
        try
        {
            var probe = snapshotService.GetProbe();
            ApplyProbe(probe);
        }
        catch (HelperRequestException error)
        {
            OverallStatus = "等待中";
            OverallMarkerBrush = WarningBrush;
            NextStep = error.Message;
            NextStepBrush = WarningBrush;
        }
        catch
        {
            OverallStatus = "读取失败";
            OverallMarkerBrush = DangerBrush;
            NextStep = "读取游戏状态失败，请确认游戏客户端仍在运行。";
            NextStepBrush = DangerBrush;
        }
    }

    private void RefreshProcesses()
    {
        try
        {
            var selectedPid = SelectedProcess?.Pid;
            var processes = snapshotService.GetProcesses().Processes
                .Select(process => new ProcessOption(
                    process.Pid,
                    process.IsSelected,
                    process.IsReadable,
                    process.Status,
                    FormatProcessDisplayName(process)))
                .ToArray();

            Processes.Clear();
            foreach (var process in processes)
            {
                Processes.Add(process);
            }

            SelectedProcess =
                Processes.FirstOrDefault(process => process.IsSelected) ??
                Processes.FirstOrDefault(process => process.Pid == selectedPid) ??
                Processes.FirstOrDefault();
        }
        catch
        {
            Processes.Clear();
            SelectedProcess = null;
        }
    }

    private void SelectProcess()
    {
        if (SelectedProcess is null)
        {
            return;
        }

        try
        {
            snapshotService.SelectProcess(SelectedProcess.Pid);
            RefreshProcesses();
            Refresh();
        }
        catch (HelperRequestException error)
        {
            NextStep = error.Message;
            NextStepBrush = WarningBrush;
        }
        catch
        {
            NextStep = "选择游戏进程失败。";
            NextStepBrush = DangerBrush;
        }
    }

    private void ClearRetainerCache()
    {
        try
        {
            snapshotService.ClearRetainerCache();
            Refresh();
        }
        catch
        {
            NextStep = "清空雇员缓存失败。";
            NextStepBrush = DangerBrush;
        }
    }

    private void OpenWeb()
    {
        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = options.WebUrl.ToString(),
                UseShellExecute = true
            });
        }
        catch
        {
            NextStep = "打开网页失败。";
            NextStepBrush = DangerBrush;
        }
    }

    private void ApplyProbe(HelperProbe probe)
    {
        CharacterLabel = probe.Character.Loaded && !string.IsNullOrWhiteSpace(probe.Character.Name)
            ? $"{probe.Character.Name} @ {probe.Character.WorldName ?? "未知服务器"}"
            : "等待游戏角色";

        var coreItems = BuildCoreItems(probe).ToArray();
        ReplaceItems(CoreStorageItems, coreItems);

        var retainerItems = probe.Retainers
            .Where(retainer => retainer.Available)
            .OrderBy(retainer => retainer.Slot)
            .Select((retainer, index) => new ReadinessItemViewModel(
                string.IsNullOrWhiteSpace(retainer.Name) ? $"雇员 {index + 1}" : retainer.Name,
                retainer.InventoryCached,
                retainer.InventoryCached ? "已读取" : "未读取"))
            .ToArray();
        ReplaceItems(RetainerItems, retainerItems);

        var coreRead = coreItems.Count(item => item.IsRead);
        var retainerRead = retainerItems.Count(item => item.IsRead);
        ProgressSummary = $"基础收纳 {coreRead}/{coreItems.Length} · 雇员 {retainerRead}/{retainerItems.Length}";
        RetainerHeader = $"雇员 {retainerRead}/{retainerItems.Length}";

        var missingCore = coreItems.FirstOrDefault(item => !item.IsRead);
        var missingRetainer = retainerItems.FirstOrDefault(item => !item.IsRead);

        if (!probe.GameProcessFound)
        {
            OverallStatus = "未连接";
            OverallMarkerBrush = WarningBrush;
            NextStep = "请先启动 FFXIV 游戏客户端。";
            NextStepBrush = WarningBrush;
            return;
        }

        if (!probe.Character.Loaded)
        {
            OverallStatus = "等待角色";
            OverallMarkerBrush = WarningBrush;
            NextStep = "请先进入角色。";
            NextStepBrush = WarningBrush;
            return;
        }

        if (missingCore is not null)
        {
            OverallStatus = "未读完";
            OverallMarkerBrush = WarningBrush;
            NextStep = $"下一步：请在游戏中打开 {missingCore.Name}。";
            NextStepBrush = WarningBrush;
            return;
        }

        if (missingRetainer is not null)
        {
            OverallStatus = "未读完";
            OverallMarkerBrush = WarningBrush;
            NextStep = $"下一步：请在游戏中打开雇员 {missingRetainer.Name}。";
            NextStepBrush = WarningBrush;
            return;
        }

        OverallStatus = "就绪";
        OverallMarkerBrush = SuccessBrush;
        NextStep = "基础收纳和雇员缓存已读取完成。";
        NextStepBrush = InkBrush;
    }

    private static IEnumerable<ReadinessItemViewModel> BuildCoreItems(HelperProbe probe)
    {
        var loadedContainerKeys = probe.Containers
            .Where(container => container.Loaded)
            .SelectMany(container => new[]
            {
                container.Key,
                container.Container,
                container.ContainerName ?? string.Empty
            })
            .Select(value => value.ToLowerInvariant())
            .ToArray();

        yield return CreateCoreItem("兵装库", IsContainerLoaded(loadedContainerKeys, "armoury", "armory"));
        yield return CreateCoreItem("背包", IsContainerLoaded(loadedContainerKeys, "inventory", "bag"));
        yield return CreateCoreItem("陆行鸟鞍囊", IsContainerLoaded(loadedContainerKeys, "saddlebag", "chocobo"));
        yield return CreateCoreItem("收藏柜", probe.Cabinet.Loaded);
        yield return CreateCoreItem("投影台", probe.DresserLoaded);
    }

    private static ReadinessItemViewModel CreateCoreItem(string name, bool isRead)
    {
        return new ReadinessItemViewModel(name, isRead, isRead ? "已读取" : "未读取");
    }

    private static bool IsContainerLoaded(IEnumerable<string> keys, params string[] aliases)
    {
        return keys.Any(key => aliases.Any(alias => key.Contains(alias, StringComparison.OrdinalIgnoreCase)));
    }

    private static void ReplaceItems<T>(ObservableCollection<T> target, IEnumerable<T> items)
    {
        target.Clear();
        foreach (var item in items)
        {
            target.Add(item);
        }
    }

    private static string FormatProcessDisplayName(GameProcessInfo process)
    {
        var startedAt = FormatStartedAt(process.StartedAt);
        return startedAt is null
            ? $"PID {process.Pid}"
            : $"PID {process.Pid} · {startedAt}";
    }

    private static string? FormatStartedAt(string? startedAt)
    {
        if (string.IsNullOrWhiteSpace(startedAt))
        {
            return null;
        }

        return DateTimeOffset.TryParse(startedAt, out var parsed)
            ? parsed.LocalDateTime.ToString("HH:mm:ss")
            : null;
    }

    private bool SetField<T>(ref T field, T value, [CallerMemberName] string? propertyName = null)
    {
        if (EqualityComparer<T>.Default.Equals(field, value))
        {
            return false;
        }

        field = value;
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(propertyName));
        return true;
    }
}

internal sealed record ProcessOption(
    int Pid,
    bool IsSelected,
    bool IsReadable,
    string Status,
    string DisplayName)
{
    public override string ToString()
    {
        return DisplayName;
    }
}

internal sealed class ReadinessItemViewModel
{
    public ReadinessItemViewModel(string name, bool isRead, string statusText)
    {
        Name = name;
        IsRead = isRead;
        StatusText = statusText;
        MarkerBrush = isRead
            ? new SolidColorBrush(Color.FromRgb(102, 199, 182))
            : new SolidColorBrush(Color.FromRgb(240, 168, 71));
        TextBrush = isRead
            ? new SolidColorBrush(Color.FromRgb(45, 38, 55))
            : new SolidColorBrush(Color.FromRgb(118, 106, 132));
    }

    public string Name { get; }
    public bool IsRead { get; }
    public string StatusText { get; }
    public Brush MarkerBrush { get; }
    public Brush TextBrush { get; }
}

internal sealed class RelayCommand : ICommand
{
    private readonly Action<object?> execute;
    private readonly Predicate<object?>? canExecute;

    public RelayCommand(Action<object?> execute, Predicate<object?>? canExecute = null)
    {
        this.execute = execute;
        this.canExecute = canExecute;
    }

    public event EventHandler? CanExecuteChanged
    {
        add => CommandManager.RequerySuggested += value;
        remove => CommandManager.RequerySuggested -= value;
    }

    public bool CanExecute(object? parameter)
    {
        return canExecute?.Invoke(parameter) ?? true;
    }

    public void Execute(object? parameter)
    {
        execute(parameter);
    }
}
