// Documented Fantrax REST API. Credentials stay in POST bodies, never URLs or logs.
type FantraxParameters = Record<string, string | number | boolean>;
type FantraxResponse = Record<string, unknown> | unknown[];

async function fantraxApi(endpoint: string, parameters: FantraxParameters = {}): Promise<FantraxResponse> {
  if (!/^[a-zA-Z]+$/.test(endpoint)) throw new Error("Invalid Fantrax endpoint");
  const secret = process.env.FANTRAX_SECRET_ID?.trim();
  // League endpoints require leagueId in the URL even for POST requests.
  const query = new URLSearchParams(Object.entries(parameters).map(([key, value]) => [key, String(value)]));
  const response = await fetch(`https://www.fantrax.com/fxea/general/${endpoint}?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "UTIFantasyRecap/1.0" },
    body: JSON.stringify({ ...parameters, ...(secret && parameters.leagueId ? { userSecretId: secret } : {}) }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`Fantrax ${endpoint} returned HTTP ${response.status}`);
  const data: unknown = await response.json();
  if (!data || typeof data !== "object") {
    throw new Error(`Fantrax ${endpoint} returned an invalid response`);
  }
  const result = data as FantraxResponse;
  if (("error" in result && result.error) || ("pageError" in result && result.pageError)) {
    throw new Error(`Fantrax ${endpoint} returned an API error`);
  }
  return result;
}

module.exports = { fantraxApi };
