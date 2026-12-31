import { ApiError, SuperXAPI, note, printJson } from "../api";
import { DEFAULT_API_URL, loadCredentials, resolveApiUrl } from "../config";

const PRICING_URL = "https://superx.so/pricing";

/**
 * `superx plans` prints what SuperX costs and how to buy it: a readable
 * summary on stderr and the API's JSON on stdout, like every other command.
 * It hits the unauthenticated GET /plans endpoint, so it works before login.
 */
export async function plans(): Promise<void> {
  const apiUrl = resolveApiUrl(loadCredentials()?.apiUrl || DEFAULT_API_URL);
  const api = new SuperXAPI({ apiKey: "", apiUrl });

  let body: any;
  try {
    body = (await api.request("/plans")).json;
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    // A server without this public endpoint asks for a key (401) or has no such route (404).
    const message =
      err.status === 401 || err.status === 404
        ? `${apiUrl} does not list plans yet`
        : err.message;
    throw new ApiError(err.status, err.code, `${message}. See prices at ${PRICING_URL}`, err.retryAfter);
  }
  if (!Array.isArray(body?.data)) {
    throw new ApiError(0, "unexpected_response", `${apiUrl}/plans did not return a plan list. See prices at ${PRICING_URL}`);
  }

  body = withCliRef(body);
  for (const plan of body.data) printPlan(plan);
  if (body.notes?.renewal) note(body.notes.renewal);
  if (body.notes?.tax) note(body.notes.tax);
  note("Buying without an account is monthly only, with no trial, and is charged today. Already have a plan? Sign in and change it instead.");
  if (body.notes?.x_sign_in) note(body.notes.x_sign_in);
  note(`Pricing page: ${body.links?.pricing || PRICING_URL}`);
  note("");
  printJson(body);
}

/** Mark buy and sign-up links as coming from the CLI; everything else stays as the API sent it. */
function withCliRef(value: any): any {
  if (typeof value === "string") return value.replace(/([?&]ref=)api-plans(?=&|#|$)/g, "$1cli");
  if (Array.isArray(value)) return value.map(withCliRef);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withCliRef(item)]));
  }
  return value;
}

function printPlan(plan: any): void {
  const prices = [plan.prices?.monthly, plan.prices?.yearly]
    .filter(Boolean)
    .map((p: any) => `$${Number(p.amount).toLocaleString("en-US")}/${p.interval}${p.note ? ` (${p.note})` : ""}`);
  note(`${plan.name}: ${prices.join(" or ")}`);
  if (plan.summary) note(`  ${plan.summary}`);
  note(`  API, MCP and CLI: ${plan.includes_api ? "yes" : "no"}`);
  const trial = plan.trial;
  note(
    `  Free trial: ${trial ? `${trial.days} days${trial.card_required ? ", card required" : ""}. ${trial.who_qualifies}. ${trial.where_it_applies}` : "none"}`
  );
  const checkout = plan.checkout || {};
  if (checkout.signed_in?.monthly) note(`  Buy, signed in, monthly: ${checkout.signed_in.monthly}`);
  if (checkout.signed_in?.yearly) note(`  Buy, signed in, yearly:  ${checkout.signed_in.yearly}`);
  if (checkout.no_account) note(`  Buy without an account:  ${checkout.no_account}`);
  note("");
}
