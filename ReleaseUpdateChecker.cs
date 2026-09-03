using System.Net.Http;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed record ReleaseUpdateInfo(string TagName, Version Version, Uri ReleasePage);

internal sealed class ReleaseUpdateChecker
{
    private static readonly Uri LatestReleasePage = new(
        "https://github.com/Yozakura9364/NSArmoireButler/releases/latest");
    private const string ReleasePathPrefix = "/Yozakura9364/NSArmoireButler/releases/tag/";
    private readonly HttpClient httpClient;

    internal ReleaseUpdateChecker()
        : this(CreateHttpClient())
    {
    }

    internal ReleaseUpdateChecker(HttpClient httpClient)
    {
        this.httpClient = httpClient;
    }

    internal async Task<ReleaseUpdateInfo?> CheckAsync(
        string currentVersion,
        CancellationToken cancellationToken = default)
    {
        if (!TryParseVersion(currentVersion, out var installedVersion))
        {
            return null;
        }

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, LatestReleasePage);
            request.Headers.UserAgent.ParseAdd("NSArmoireButler-UpdateChecker/1.0");

            using var response = await httpClient.SendAsync(
                request,
                HttpCompletionOption.ResponseHeadersRead,
                cancellationToken);
            var statusCode = (int)response.StatusCode;
            var location = response.Headers.Location;
            if (statusCode is not (301 or 302 or 303 or 307 or 308)
                || location is null)
            {
                return null;
            }

            var releasePage = location.IsAbsoluteUri
                ? location
                : new Uri(LatestReleasePage, location);
            var release = ParseReleasePage(releasePage);
            return release is not null && release.Version > installedVersion ? release : null;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            return null;
        }
        catch (HttpRequestException)
        {
            return null;
        }
        catch (TaskCanceledException)
        {
            return null;
        }
        catch (UriFormatException)
        {
            return null;
        }
    }

    private static ReleaseUpdateInfo? ParseReleasePage(Uri releasePage)
    {
        if (!string.Equals(releasePage.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)
            || !string.Equals(releasePage.Host, "github.com", StringComparison.OrdinalIgnoreCase)
            || !releasePage.AbsolutePath.StartsWith(
                ReleasePathPrefix,
                StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var escapedTagName = releasePage.AbsolutePath[ReleasePathPrefix.Length..];
        if (string.IsNullOrWhiteSpace(escapedTagName)
            || escapedTagName.Contains('/'))
        {
            return null;
        }

        var tagName = Uri.UnescapeDataString(escapedTagName).Trim();
        return TryParseVersion(tagName, out var version)
            ? new ReleaseUpdateInfo(tagName, version, releasePage)
            : null;
    }

    private static bool TryParseVersion(string value, out Version version)
    {
        var normalized = value.Trim();
        if (normalized.StartsWith('v') || normalized.StartsWith('V'))
        {
            normalized = normalized[1..];
        }

        return Version.TryParse(normalized, out version!);
    }

    private static HttpClient CreateHttpClient()
    {
        var client = new HttpClient(new HttpClientHandler
        {
            AllowAutoRedirect = false
        })
        {
            Timeout = TimeSpan.FromSeconds(5)
        };
        return client;
    }
}
