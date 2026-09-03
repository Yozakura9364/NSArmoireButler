using System.Net;
using NightingaleSilence.NSArmoire.Helper;

internal static class Program
{
    private const string ReleaseUrl =
        "https://github.com/Yozakura9364/NSArmoireButler/releases/tag/v0.5.3";

    public static async Task<int> Main()
    {
        var tests = new (string Name, Func<Task> Run)[]
        {
            ("newer release redirect is returned", NewerReleaseRedirectIsReturned),
            ("same release is ignored", SameReleaseIsIgnored),
            ("external redirect is rejected", ExternalRedirectIsRejected),
            ("other repository redirect is rejected", OtherRepositoryRedirectIsRejected),
            ("invalid release tag is rejected", InvalidReleaseTagIsRejected),
            ("non-redirect responses are ignored", NonRedirectResponsesAreIgnored),
            ("network errors are ignored", NetworkErrorsAreIgnored)
        };

        var failures = new List<string>();
        foreach (var test in tests)
        {
            try
            {
                await test.Run();
                Console.WriteLine($"PASS {test.Name}");
            }
            catch (Exception exception)
            {
                failures.Add($"FAIL {test.Name}: {exception.Message}");
            }
        }

        foreach (var failure in failures)
        {
            Console.Error.WriteLine(failure);
        }

        return failures.Count == 0 ? 0 : 1;
    }

    private static async Task NewerReleaseRedirectIsReturned()
    {
        HttpRequestMessage? capturedRequest = null;
        var checker = CreateRedirectChecker(ReleaseUrl, request => capturedRequest = request);

        var update = await checker.CheckAsync("0.5.2");

        Assert(update is not null, "Expected a newer release.");
        Assert(update!.TagName == "v0.5.3", "Expected the returned release tag.");
        Assert(update.ReleasePage.AbsoluteUri == ReleaseUrl, "Expected the trusted release URL.");
        Assert(
            capturedRequest?.RequestUri?.AbsoluteUri
                == "https://github.com/Yozakura9364/NSArmoireButler/releases/latest",
            "Expected the public GitHub latest-release route.");
        Assert(
            capturedRequest!.Headers.UserAgent.ToString().Contains("NSArmoireButler-UpdateChecker"),
            "Expected an update-checker User-Agent.");
    }

    private static async Task SameReleaseIsIgnored()
    {
        var checker = CreateRedirectChecker(ReleaseUrl.Replace("0.5.3", "0.5.2"));
        Assert(await checker.CheckAsync("0.5.2") is null, "Expected the installed release to be ignored.");
    }

    private static async Task ExternalRedirectIsRejected()
    {
        var checker = CreateRedirectChecker("https://example.com/download.exe");
        Assert(await checker.CheckAsync("0.5.2") is null, "Expected external URLs to be rejected.");
    }

    private static async Task OtherRepositoryRedirectIsRejected()
    {
        var checker = CreateRedirectChecker(
            "https://github.com/Yozakura9364/OtherRepository/releases/tag/v0.5.3");
        Assert(await checker.CheckAsync("0.5.2") is null, "Expected other repositories to be rejected.");
    }

    private static async Task InvalidReleaseTagIsRejected()
    {
        var checker = CreateRedirectChecker(
            "https://github.com/Yozakura9364/NSArmoireButler/releases/tag/latest");
        Assert(await checker.CheckAsync("0.5.2") is null, "Expected invalid versions to be rejected.");
    }

    private static async Task NonRedirectResponsesAreIgnored()
    {
        var checker = CreateChecker(new HttpResponseMessage(HttpStatusCode.OK));
        Assert(await checker.CheckAsync("0.5.2") is null, "Expected non-redirect responses to be ignored.");
    }

    private static async Task NetworkErrorsAreIgnored()
    {
        using var client = new HttpClient(new StubHttpMessageHandler(
            _ => throw new HttpRequestException("offline")));
        var checker = new ReleaseUpdateChecker(client);
        Assert(await checker.CheckAsync("0.5.2") is null, "Expected network errors to be ignored.");
    }

    private static ReleaseUpdateChecker CreateRedirectChecker(
        string location,
        Action<HttpRequestMessage>? inspectRequest = null)
    {
        var response = new HttpResponseMessage(HttpStatusCode.Found);
        response.Headers.Location = new Uri(location);
        return CreateChecker(response, inspectRequest);
    }

    private static ReleaseUpdateChecker CreateChecker(
        HttpResponseMessage response,
        Action<HttpRequestMessage>? inspectRequest = null)
    {
        var handler = new StubHttpMessageHandler(request =>
        {
            inspectRequest?.Invoke(request);
            return response;
        });
        return new ReleaseUpdateChecker(new HttpClient(handler));
    }

    private static void Assert(bool condition, string message)
    {
        if (!condition)
        {
            throw new InvalidOperationException(message);
        }
    }

    private sealed class StubHttpMessageHandler(
        Func<HttpRequestMessage, HttpResponseMessage> send) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            return Task.FromResult(send(request));
        }
    }
}
