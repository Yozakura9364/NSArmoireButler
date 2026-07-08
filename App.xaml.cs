using System.Windows;

namespace NightingaleSilence.NSArmoire.Helper;

public partial class App : Application
{
    private readonly SnapshotService? snapshotService;
    private readonly LocalHttpServer? server;

    public App()
    {
        InitializeComponent();
    }

    internal App(SnapshotService snapshotService, LocalHttpServer server)
    {
        InitializeComponent();
        this.snapshotService = snapshotService;
        this.server = server;
    }

    protected override void OnExit(ExitEventArgs e)
    {
        server?.Stop();
        snapshotService?.Dispose();
        base.OnExit(e);
    }
}
