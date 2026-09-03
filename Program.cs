using System.Net;
using System.Text;
using System.Windows;

namespace NightingaleSilence.NSArmoire.Helper;

internal static class Program
{
    [STAThread]
    public static void Main(string[] args)
    {
        try
        {
            Console.OutputEncoding = Encoding.UTF8;
        }
        catch
        {
            // WinExe builds do not always have a console attached.
        }

        var options = HelperOptions.Parse(args);
        var snapshotService = new SnapshotService(new GameProcessLocator(), options.Pid);
        var server = new LocalHttpServer(
            snapshotService,
            options.Port,
            options.AllowedOrigins,
            options.WebRoot);

        var app = new App(snapshotService, server);
        var window = new MainWindow(options.WorkbenchUrl, new ReleaseUpdateChecker());
        server.ShutdownRequested += () =>
        {
            app.Dispatcher.BeginInvoke(() =>
            {
                window.Close();
                app.Shutdown();
            });
            _ = Task.Run(async () =>
            {
                await Task.Delay(750);
                Environment.Exit(0);
            });
        };

        Task.Run(() =>
        {
            try
            {
                server.Run();
            }
            catch (HttpListenerException)
            {
                window.ReportServerError();
            }
            catch
            {
                window.ReportServerError();
            }
        });

        app.Run(window);
    }
}
