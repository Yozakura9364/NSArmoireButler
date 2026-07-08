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
            options.WebUrl,
            options.OpenWebOnStart);

        var viewModel = new ButlerViewModel(snapshotService, options);
        var app = new App(snapshotService, server);
        var window = new MainWindow
        {
            DataContext = viewModel
        };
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
            catch (HttpListenerException error)
            {
                viewModel.ReportServerError(error.ErrorCode switch
                {
                    32 or 183 => $"端口 {options.Port} 已被占用，请关闭旧的衣柜管家或使用 --port 指定其他端口。",
                    _ => "本地接口启动失败。"
                });
            }
            catch
            {
                viewModel.ReportServerError("本地接口启动失败。");
            }
        });

        viewModel.Start();
        app.Run(window);
    }
}
