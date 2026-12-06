const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const run = Date.now().toString(36);
let failed = 0;

type Reply = { status: number; body: any; text: string; headers: Headers };

async function call(
  method: string,
  path: string,
  options: {
    body?: unknown;
    form?: Record<string, unknown>;
    token?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { ...options.headers };
  let payload: FormData | string | undefined;

  if (options.form !== undefined) {
    const form = new FormData();
    for (const [key, value] of Object.entries(options.form)) {
      form.append(key, String(value));
    }
    payload = form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(options.body);
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await fetch(BASE + path, { method, headers, body: payload });
  const text = await response.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: response.status, body, text, headers: response.headers };
}

function check(name: string, ok: boolean) {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}

async function auth() {
  const anna = {
    username: `anna_${run}`,
    email: `anna_${run}@example.com`,
    password: "secret123",
    name: "Анна",
  };

  const registered = await call("POST", "/auth/register", { body: anna });
  check("register returns 201", registered.status === 201);
  check(
    "register returns user without password",
    registered.body?.user?.username === anna.username &&
      registered.body?.user?.email === anna.email &&
      !("password" in (registered.body?.user ?? {})),
  );
  check(
    "register returns token pair",
    typeof registered.body?.accessToken === "string" &&
      typeof registered.body?.refreshToken === "string",
  );

  const duplicate = await call("POST", "/auth/register", {
    body: { ...anna, email: `other_${run}@example.com` },
  });
  check(
    "register with taken username returns 409",
    duplicate.status === 409 &&
      duplicate.body?.error === "Username or email already taken",
  );

  const invalid = await call("POST", "/auth/register", {
    body: { username: "ab", email: "nope", password: "123", name: "A" },
  });
  check(
    "register with invalid body returns 400 with details",
    invalid.status === 400 &&
      Array.isArray(invalid.body?.details?.body) &&
      invalid.body.details.body.length === 4,
  );

  const wrongPassword = await call("POST", "/auth/login", {
    body: { username: anna.username, password: "wrong-password" },
  });
  const unknownUser = await call("POST", "/auth/login", {
    body: { username: `ghost_${run}`, password: "secret123" },
  });
  check(
    "login with wrong password returns 401",
    wrongPassword.status === 401 &&
      wrongPassword.body?.error === "Invalid credentials",
  );
  check(
    "login with unknown user returns the same 401",
    unknownUser.status === 401 && unknownUser.text === wrongPassword.text,
  );

  const loggedIn = await call("POST", "/auth/login", {
    body: { username: anna.username, password: anna.password },
  });
  check(
    "login returns 200 with user and tokens",
    loggedIn.status === 200 &&
      loggedIn.body?.user?.username === anna.username &&
      !("password" in (loggedIn.body?.user ?? {})) &&
      typeof loggedIn.body?.refreshToken === "string",
  );

  const replaced = await call("POST", "/auth/refresh", {
    body: { refreshToken: registered.body?.refreshToken },
  });
  check("login replaces the previous refresh token", replaced.status === 401);

  const refreshed = await call("POST", "/auth/refresh", {
    body: { refreshToken: loggedIn.body?.refreshToken },
  });
  check(
    "refresh returns 200 with a new pair",
    refreshed.status === 200 &&
      typeof refreshed.body?.accessToken === "string" &&
      typeof refreshed.body?.refreshToken === "string" &&
      refreshed.body.refreshToken !== loggedIn.body?.refreshToken,
  );

  const reused = await call("POST", "/auth/refresh", {
    body: { refreshToken: loggedIn.body?.refreshToken },
  });
  check("rotated refresh token is rejected with 401", reused.status === 401);

  const garbage = await call("POST", "/auth/refresh", {
    body: { refreshToken: "not-a-token" },
  });
  check("malformed refresh token returns 401", garbage.status === 401);

  const accessAsRefresh = await call("POST", "/auth/refresh", {
    body: { refreshToken: refreshed.body?.accessToken },
  });
  check("access token is rejected as refresh token", accessAsRefresh.status === 401);

  const accessToken: string = refreshed.body?.accessToken;
  const refreshToken: string = refreshed.body?.refreshToken;

  const anonymous = await call("GET", "/auth/me");
  check("me without token returns 401", anonymous.status === 401);

  const badToken = await call("GET", "/auth/me", { token: "broken.token.value" });
  check("me with invalid token returns 401", badToken.status === 401);

  const refreshAsAccess = await call("GET", "/auth/me", { token: refreshToken });
  check("refresh token is rejected as access token", refreshAsAccess.status === 401);

  const me = await call("GET", "/auth/me", { token: accessToken });
  check(
    "me returns profile without password",
    me.status === 200 &&
      me.body?.username === anna.username &&
      typeof me.body?.createdAt === "string" &&
      !("password" in (me.body ?? {})),
  );

  return { accessToken, refreshToken, userId: me.body?.id as number };
}

async function announcements(owner: { accessToken: string; userId: number }) {
  const valid = {
    title: "Продам велосипед",
    description: "Гірський велосипед, 21 швидкість",
    price: 8000,
    category: "sale",
  };

  const anonymous = await call("POST", "/announcements", { form: valid });
  check("create without token returns 401", anonymous.status === 401);

  const invalid = await call("POST", "/announcements", {
    token: owner.accessToken,
    form: { title: "abc", description: "short", price: -5, category: "car" },
  });
  check(
    "create with invalid body returns 400 with details",
    invalid.status === 400 &&
      Array.isArray(invalid.body?.details?.body) &&
      invalid.body.details.body.length === 4,
  );

  const created = await call("POST", "/announcements", {
    token: owner.accessToken,
    form: { ...valid, userId: 999999 },
  });
  check(
    "create returns 201 with author taken from token",
    created.status === 201 &&
      created.body?.title === valid.title &&
      created.body?.user?.id === owner.userId &&
      !("password" in (created.body?.user ?? {})),
  );
  check("announcement without photo has imageUrl null", created.body?.imageUrl === null);

  const asJson = await call("POST", "/announcements", {
    token: owner.accessToken,
    body: valid,
  });
  check(
    "create with a JSON body returns 415",
    asJson.status === 415 &&
      asJson.body?.error === "Content-Type must be multipart/form-data",
  );

  const id: number = created.body?.id;

  for (let index = 1; index <= 12; index += 1) {
    await call("POST", "/announcements", {
      token: owner.accessToken,
      form: {
        title: `Ноутбук ${run} №${index}`,
        description: "Відмінний стан, 16GB RAM",
        price: 18000 + index,
        category: "sale",
      },
    });
  }
  const search = encodeURIComponent(`НОУТБУК ${run}`);

  const firstPage = await call("GET", `/announcements?search=${search}`);
  check(
    "list returns data and pagination",
    firstPage.status === 200 &&
      Array.isArray(firstPage.body?.data) &&
      firstPage.body?.pagination?.total === 12 &&
      firstPage.body?.pagination?.page === 1 &&
      firstPage.body?.pagination?.totalPages === 2 &&
      firstPage.body?.pagination?.perPage === 10,
  );
  check(
    "search is case-insensitive and page holds 10 items",
    firstPage.body?.data?.length === 10,
  );
  check(
    "default sort is newest first",
    firstPage.body?.data?.[0]?.title === `Ноутбук ${run} №12`,
  );
  check(
    "list items include author",
    firstPage.body?.data?.[0]?.user?.id === owner.userId,
  );

  const secondPage = await call("GET", `/announcements?search=${search}&page=2`);
  check(
    "second page holds the remaining 2 items",
    secondPage.body?.data?.length === 2 && secondPage.body?.pagination?.page === 2,
  );

  const oldest = await call("GET", `/announcements?search=${search}&sort=oldest`);
  check(
    "sort=oldest returns oldest first",
    oldest.body?.data?.[0]?.title === `Ноутбук ${run} №1`,
  );

  const badQuery = await call("GET", "/announcements?page=0&sort=random");
  check(
    "invalid query returns 400 with details",
    badQuery.status === 400 && Array.isArray(badQuery.body?.details?.query),
  );

  const all = await call("GET", "/announcements");
  check(
    "list without search returns all announcements",
    all.status === 200 && all.body?.pagination?.total >= 13,
  );

  const one = await call("GET", `/announcements/${id}`);
  check(
    "get by id returns the announcement with author",
    one.status === 200 && one.body?.id === id && one.body?.user?.id === owner.userId,
  );

  const missing = await call("GET", "/announcements/2147483000");
  check(
    "get by unknown id returns 404",
    missing.status === 404 && missing.body?.error === "Announcement not found",
  );

  const badId = await call("GET", "/announcements/abc");
  check(
    "get by non-numeric id returns 400",
    badId.status === 400 && Array.isArray(badId.body?.details?.params),
  );

  const emptyPatch = await call("PATCH", `/announcements/${id}`, {
    token: owner.accessToken,
    form: {},
  });
  check("patch with empty body returns 400", emptyPatch.status === 400);

  const anonymousPatch = await call("PATCH", `/announcements/${id}`, {
    form: { price: 1 },
  });
  check("patch without token returns 401", anonymousPatch.status === 401);

  await new Promise((resolve) => setTimeout(resolve, 20));
  const patched = await call("PATCH", `/announcements/${id}`, {
    token: owner.accessToken,
    form: { price: 6500 },
  });
  check(
    "patch updates only the given field",
    patched.status === 200 &&
      patched.body?.price === 6500 &&
      patched.body?.title === valid.title,
  );
  check(
    "patch refreshes updatedAt",
    typeof patched.body?.updatedAt === "string" &&
      patched.body.updatedAt !== created.body?.updatedAt &&
      patched.body.createdAt === created.body?.createdAt,
  );

  const stranger = await call("POST", "/auth/register", {
    body: {
      username: `boris_${run}`,
      email: `boris_${run}@example.com`,
      password: "secret123",
      name: "Борис",
    },
  });
  const strangerToken: string = stranger.body?.accessToken;

  const foreignPatch = await call("PATCH", `/announcements/${id}`, {
    token: strangerToken,
    form: { price: 1 },
  });
  check(
    "patch of a foreign announcement returns 403",
    foreignPatch.status === 403 && foreignPatch.body?.error === "Access denied",
  );

  const foreignDelete = await call("DELETE", `/announcements/${id}`, {
    token: strangerToken,
  });
  check(
    "delete of a foreign announcement returns 403",
    foreignDelete.status === 403 && foreignDelete.body?.error === "Access denied",
  );

  const anonymousDelete = await call("DELETE", `/announcements/${id}`);
  check("delete without token returns 401", anonymousDelete.status === 401);

  const deleted = await call("DELETE", `/announcements/${id}`, {
    token: owner.accessToken,
  });
  check(
    "delete returns 204 without body",
    deleted.status === 204 && deleted.text === "",
  );

  const afterDelete = await call("GET", `/announcements/${id}`);
  check("deleted announcement returns 404", afterDelete.status === 404);

  const deleteAgain = await call("DELETE", `/announcements/${id}`, {
    token: owner.accessToken,
  });
  check("delete of unknown id returns 404", deleteAgain.status === 404);
}

async function logout(session: { accessToken: string; refreshToken: string }) {
  const anonymous = await call("POST", "/auth/logout");
  check("logout without token returns 401", anonymous.status === 401);

  const loggedOut = await call("POST", "/auth/logout", { token: session.accessToken });
  check(
    "logout returns 204 without body",
    loggedOut.status === 204 && loggedOut.text === "",
  );

  const refreshed = await call("POST", "/auth/refresh", {
    body: { refreshToken: session.refreshToken },
  });
  check("refresh token is invalid after logout", refreshed.status === 401);

  const again = await call("POST", "/auth/logout", { token: session.accessToken });
  check("repeated logout still returns 204", again.status === 204);
}

async function docs() {
  const page = await call("GET", "/api-docs/");
  check(
    "api-docs page opens",
    page.status === 200 && page.text.includes("swagger-ui"),
  );

  const init = await call("GET", "/api-docs/swagger-ui-init.js");
  const documented = [
    "/auth/register",
    "/auth/login",
    "/auth/refresh",
    "/auth/logout",
    "/auth/me",
    "/announcements",
    "/announcements/{id}",
  ].every((path) => init.text.includes(`"${path}"`));
  check("all routes are documented", documented);
  check("bearerAuth scheme is registered", init.text.includes('"bearerAuth"'));
  check(
    "photo routes are documented as multipart",
    init.text.includes('"multipart/form-data"'),
  );
}

async function security() {
  const plain = await call("GET", "/announcements");
  check(
    "helmet headers are present",
    plain.headers.get("x-content-type-options") === "nosniff" &&
      plain.headers.get("x-powered-by") === null,
  );

  const foreign = await call("GET", "/announcements", {
    headers: { Origin: "http://evil.example" },
  });
  check(
    "foreign origin returns 403",
    foreign.status === 403 && foreign.body?.error === "Not allowed by CORS",
  );
}

async function main() {
  const session = await auth();
  await announcements(session);
  await logout(session);
  await docs();
  await security();
  console.log(failed === 0 ? "\nAll checks passed" : `\n${failed} checks failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
