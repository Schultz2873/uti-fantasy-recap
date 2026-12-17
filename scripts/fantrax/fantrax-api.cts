// Documented Fantrax REST API. Credentials stay in POST bodies, never URLs or logs.
type FantraxParameters = Record<string, string | number | boolean>;
type FantraxResponse = Record<string, unknown> | unknown[];

async function fantraxApi(endpoint: string, parameters: FantraxParameters = {}): Promise<FantraxResponse> {
  if (!/^[a-zA-Z]+$/.test(endpoint)) throw new Error("Invalid Fantrax endpoint");
  const apiKey = process.env.FANTRAX_API_KEY?.trim();
  if (!apiKey) throw new Error("FANTRAX_API_KEY is required for the Fantrax API");
  if (Object.keys(parameters).some(key => /^(apiKey|userSecretId)$/i.test(key))) {
    throw new Error("Use environment variables for Fantrax credentials");
  }
  const secret = process.env.FANTRAX_SECRET_ID?.trim();
  // League endpoints require leagueId in the URL even for POST requests.
  const query = new URLSearchParams(Object.entries(parameters).map(([key, value]) => [key, String(value)]));
  const response = await fetch(`https://www.fantrax.com/fxea/general/${endpoint}?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "UTIFantasyRecap/1.0" },
    body: JSON.stringify({ ...parameters, apiKey, ...(secret && parameters.leagueId ? { userSecretId: secret } : {}) }),
    redirect: "error", // Explicit league IDs avoid the default-season redirect. Never forward credentials.
    signal: AbortSignal.timeout(30000)
  }).catch(() => {
    throw new Error(`Fantrax ${endpoint} request failed before receiving a response`);
  });
  if (!response.ok) throw new Error(`Fantrax ${endpoint} returned HTTP ${response.status}`);
  const data: unknown = await response.json().catch(() => {
    throw new Error(`Fantrax ${endpoint} returned invalid JSON (HTTP ${response.status})`);
  });
  if (!data || typeof data !== "object") {
    throw new Error(`Fantrax ${endpoint} returned an invalid response`);
  }
  const result = data as FantraxResponse;
  const error = ("error" in result && result.error) || ("pageError" in result && result.pageError);
  if (error) {
    // Only emit known labels. Provider text may echo credentials or session data.
    const detail = typeof error === "object" ? error : null;
    const code = detail && "code" in detail && detail.code === "WARNING" ? " WARNING" : "";
    const reason = detail && "message" in detail && typeof detail.message === "string" &&
      detail.message.startsWith("This API requires an API key.") ? ": API key required" : "";
    throw new Error(`Fantrax ${endpoint} returned an API error${code} (HTTP ${response.status})${reason}`);
  }
  return result;
}

module.exports = { fantraxApi };
