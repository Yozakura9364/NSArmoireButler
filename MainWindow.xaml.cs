using System.Windows;
using System.Windows.Input;
using Microsoft.Web.WebView2.Core;

namespace NightingaleSilence.NSArmoire.Helper;

public partial class MainWindow : Window
{
    private readonly Uri workbenchUrl;
    private bool webViewInitialized;

    internal MainWindow(Uri workbenchUrl)
    {
        this.workbenchUrl = workbenchUrl;
        InitializeComponent();
        Loaded += MainWindow_OnLoaded;
    }

    private async void MainWindow_OnLoaded(object sender, RoutedEventArgs e)
    {
        await InitializeWebView();
    }

    private async Task InitializeWebView()
    {
        LoadingOverlay.Visibility = Visibility.Visible;
        ErrorOverlay.Visibility = Visibility.Collapsed;

        try
        {
            if (!webViewInitialized)
            {
                await WorkbenchWebView.EnsureCoreWebView2Async();
                WorkbenchWebView.CoreWebView2.Settings.AreDevToolsEnabled = false;
                WorkbenchWebView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                WorkbenchWebView.CoreWebView2.Settings.IsZoomControlEnabled = true;
                webViewInitialized = true;
            }

            WorkbenchWebView.Source = workbenchUrl;
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ErrorMessageText.Text = "需要安装 Microsoft Edge WebView2 Runtime";
            ShowWebViewError();
        }
        catch
        {
            ErrorMessageText.Text = "本地工作台加载失败";
            ShowWebViewError();
        }
    }

    private void WorkbenchWebView_OnNavigationCompleted(
        object sender,
        CoreWebView2NavigationCompletedEventArgs e)
    {
        if (e.IsSuccess)
        {
            LoadingOverlay.Visibility = Visibility.Collapsed;
            ErrorOverlay.Visibility = Visibility.Collapsed;
            return;
        }

        ShowWebViewError();
    }

    private void ShowWebViewError()
    {
        LoadingOverlay.Visibility = Visibility.Collapsed;
        ErrorOverlay.Visibility = Visibility.Visible;
    }

    internal void ReportServerError()
    {
        Dispatcher.BeginInvoke(() =>
        {
            ErrorMessageText.Text = "本地服务启动失败";
            ShowWebViewError();
        });
    }

    private async void RetryButton_OnClick(object sender, RoutedEventArgs e)
    {
        await InitializeWebView();
    }

    private void TitleBar_OnMouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        if (e.ClickCount == 2)
        {
            ToggleMaximized();
            return;
        }

        DragMove();
    }

    private void MinimizeButton_OnClick(object sender, RoutedEventArgs e)
    {
        WindowState = WindowState.Minimized;
    }

    private void MaximizeButton_OnClick(object sender, RoutedEventArgs e)
    {
        ToggleMaximized();
    }

    private void ToggleMaximized()
    {
        WindowState = WindowState == WindowState.Maximized
            ? WindowState.Normal
            : WindowState.Maximized;
    }

    private void PinButton_OnClick(object sender, RoutedEventArgs e)
    {
        Topmost = !Topmost;
        PinButton.Background = Topmost
            ? (System.Windows.Media.Brush)FindResource("PinkBrush")
            : (System.Windows.Media.Brush)FindResource("CyanBrush");
    }

    private void CloseButton_OnClick(object sender, RoutedEventArgs e)
    {
        Close();
    }

    protected override void OnClosed(EventArgs e)
    {
        WorkbenchWebView.Dispose();
        base.OnClosed(e);
    }
}
