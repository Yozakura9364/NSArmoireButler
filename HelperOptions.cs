using System;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed record HelperOptions(
    int Port,
    int? Pid,
    IReadOnlySet<string> AllowedOrigins,
    string WebRoot)
{
    public Uri WorkbenchUrl =>
        new($"http://127.0.0.1:{Port}/#/ffxiv/armoire?connect=1");

    public static HelperOptions Parse(string[] args)
    {
        var port = 8015;
        int? pid = null;
        var allowedOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var webRoot = Path.Combine(AppContext.BaseDirectory, "web");

        for (var index = 0; index < args.Length; index++)
        {
            var current = args[index];
            var next = index + 1 < args.Length ? args[index + 1] : null;

            switch (current)
            {
                case "--port" when int.TryParse(next, out var parsedPort):
                    port = parsedPort;
                    index++;
                    break;
                case "--pid" when int.TryParse(next, out var parsedPid):
                    pid = parsedPid;
                    index++;
                    break;
                case "--allow-origin" when !string.IsNullOrWhiteSpace(next):
                    allowedOrigins.Add(next);
                    index++;
                    break;
                case "--web-root" when !string.IsNullOrWhiteSpace(next):
                    webRoot = Path.GetFullPath(next);
                    index++;
                    break;
            }
        }

        return new HelperOptions(port, pid, allowedOrigins, webRoot);
    }
}
