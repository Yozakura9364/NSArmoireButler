using System;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed record HelperOptions(
    int Port,
    int? Pid,
    IReadOnlySet<string> AllowedOrigins,
    Uri WebUrl,
    bool OpenWebOnStart)
{
    private const string DefaultWebUrl = "https://nightingalesilence.com/#/ffxiv/armoire?connect=1";

    public static HelperOptions Parse(string[] args)
    {
        var port = 8015;
        int? pid = null;
        var allowedOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var webUrl = new Uri(DefaultWebUrl);
        var openWebOnStart = true;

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
                case "--no-open-web":
                    openWebOnStart = false;
                    break;
                case "--open-web":
                    openWebOnStart = true;
                    break;
                case "--web-url" when !string.IsNullOrWhiteSpace(next):
                    if (TryParseWebUrl(next, out var parsedWebUrl))
                    {
                        webUrl = parsedWebUrl;
                    }

                    index++;
                    break;
            }
        }

        return new HelperOptions(port, pid, allowedOrigins, webUrl, openWebOnStart);
    }

    private static bool TryParseWebUrl(string? value, out Uri webUrl)
    {
        if (Uri.TryCreate(value, UriKind.Absolute, out var parsed)
            && parsed.Scheme is "http" or "https")
        {
            webUrl = parsed;
            return true;
        }

        webUrl = new Uri(DefaultWebUrl);
        return false;
    }
}
