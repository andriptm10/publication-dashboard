const SCOPUS_ID = "57222618904";
const SCHOLAR_ID = "825itBQAAAAJ";
const REQUEST_TIMEOUT_MS = 10000;

const FALLBACK = {
  scopus: {
    id: SCOPUS_ID,
    hIndex: 11,
    live: false,
    source: "verified-snapshot",
    profileUrl: `https://www.scopus.com/authid/detail.uri?authorId=${SCOPUS_ID}`,
  },
  scholar: {
    id: SCHOLAR_ID,
    hIndex: 14,
    live: false,
    source: "verified-snapshot",
    profileUrl: `https://scholar.google.com/citations?user=${SCHOLAR_ID}&hl=en`,
  },
};

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function getScopusMetric(apiKey) {
  if (!apiKey) throw new Error("Scopus API key is not configured");
  const response = await fetchWithTimeout(
    `https://api.elsevier.com/content/author/author_id/${SCOPUS_ID}?view=METRICS`,
    {
      headers: {
        Accept: "application/json",
        "X-ELS-APIKey": apiKey,
      },
    },
  );
  if (!response.ok) throw new Error(`Scopus API returned ${response.status}`);
  const data = await response.json();
  const profile = data?.["author-retrieval-response"]?.[0];
  const hIndex = Number(profile?.["h-index"] ?? profile?.coredata?.["h-index"]);
  if (!Number.isFinite(hIndex)) throw new Error("Scopus h-index was missing");
  return { ...FALLBACK.scopus, hIndex, live: true, source: "elsevier" };
}

async function getScholarFromSerpApi(apiKey) {
  const params = new URLSearchParams({
    engine: "google_scholar_author",
    author_id: SCHOLAR_ID,
    hl: "en",
    api_key: apiKey,
  });
  const response = await fetchWithTimeout(`https://serpapi.com/search.json?${params}`);
  if (!response.ok) throw new Error(`Google Scholar provider returned ${response.status}`);
  const data = await response.json();
  const hIndexRow = data?.cited_by?.table?.find(
    (row) => row.h_index || row.indice_h,
  );
  const hIndex = Number(hIndexRow?.h_index?.all ?? hIndexRow?.indice_h?.all);
  if (!Number.isFinite(hIndex)) throw new Error("Google Scholar h-index was missing");
  return { ...FALLBACK.scholar, hIndex, live: true, source: "serpapi" };
}

async function getScholarFromPublicProfile() {
  const response = await fetchWithTimeout(
    `https://scholar.google.com/citations?user=${SCHOLAR_ID}&hl=en`,
    {
      headers: {
        Accept: "text/html",
        "User-Agent": "Mozilla/5.0 (compatible; PublicationDashboard/1.0)",
      },
    },
  );
  if (!response.ok) throw new Error(`Google Scholar profile returned ${response.status}`);
  const html = await response.text();
  const row = [...html.matchAll(/<tr[^>]*>[\s\S]*?<\/tr>/gi)]
    .map((match) => match[0])
    .find((candidate) => />\s*h-index\s*</i.test(candidate));
  const values = row
    ? [...row.matchAll(/<td[^>]*class="[^"]*gsc_rsb_std[^"]*"[^>]*>\s*([\d,]+)\s*<\/td>/gi)]
    : [];
  const hIndex = Number(values[0]?.[1]?.replaceAll(",", ""));
  if (!Number.isFinite(hIndex)) throw new Error("Google Scholar h-index was missing");
  return { ...FALLBACK.scholar, hIndex, live: true, source: "google-scholar" };
}

async function getScholarMetric(apiKey) {
  if (apiKey) {
    try {
      return await getScholarFromSerpApi(apiKey);
    } catch (error) {
      console.warn("SerpAPI refresh failed; trying the public Scholar profile.", error);
    }
  }
  return getScholarFromPublicProfile();
}

function safeSyncStatus(result, configured) {
  if (result.status === "fulfilled" && result.value.live) return "live";
  const message = result.status === "rejected" ? String(result.reason?.message || result.reason) : "";
  if (!configured || /not configured/i.test(message)) return "missing-key";
  if (/401|invalid/i.test(message)) return "invalid-key";
  if (/403|forbidden|entitlement/i.test(message)) return "access-denied";
  if (/429|quota/i.test(message)) return "quota-limited";
  return "unavailable";
}

function normalizeSecret(value) {
  const normalized = String(value || "").trim();
  const quoted = normalized.match(/^(["'])([\s\S]*)\1$/);
  return (quoted?.[2] || normalized).trim();
}

export default async () => {
  const scopusApiKey = normalizeSecret(Netlify.env.get("ELSEVIER_API_KEY"));
  const scholarApiKey = normalizeSecret(Netlify.env.get("SERPAPI_KEY"));
  const [scopusResult, scholarResult] = await Promise.allSettled([
    getScopusMetric(scopusApiKey),
    getScholarMetric(scholarApiKey),
  ]);

  const scopus = scopusResult.status === "fulfilled" ? scopusResult.value : FALLBACK.scopus;
  const scholar = scholarResult.status === "fulfilled" ? scholarResult.value : FALLBACK.scholar;

  return new Response(
    JSON.stringify({
      scopus,
      scholar,
      updatedAt: new Date().toISOString(),
      live: scopus.live || scholar.live,
      sync: {
        scopus: safeSyncStatus(scopusResult, Boolean(scopusApiKey)),
        scholar: safeSyncStatus(scholarResult, Boolean(scholarApiKey)),
      },
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=900, s-maxage=21600, stale-while-revalidate=86400",
      },
    },
  );
};
