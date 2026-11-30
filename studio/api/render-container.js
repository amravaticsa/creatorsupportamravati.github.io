import { DurableObject } from "cloudflare:workers";

const INACTIVITY_TIMEOUT_MS = 2 * 60 * 1000;

export class CsaStudioRenderContainer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    if (ctx.container.running) {
      void ctx.blockConcurrencyWhile(() =>
        ctx.container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS)
      );
      this.observeExit();
    }
  }

  observeExit() {
    const container = this.ctx.container;
    if (!container.running) return;
    this.ctx.waitUntil(
      container.monitor()
        .then(() => console.log("CSA Studio render container exited"))
        .catch((error) => console.error("CSA Studio render container stopped:", error))
    );
  }

  async fetch(request) {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    const path = new URL(request.url).pathname;
    if (path !== "/start" && path !== "/touch") return new Response("Not found", { status: 404 });

    const container = this.ctx.container;
    if (path === "/start" && !container.running) {
      const token = String(this.env.RENDER_RUNNER_TOKEN || "");
      if (token.length < 32) {
        return Response.json({ ok: false, error: "Render runner secret is not configured." }, { status: 503 });
      }
      await container.start({
        image: "registry.cloudflare.com/9a6f6dbd52dcdcf349fb011ad8783773/csa-studio-render-worker:staging@sha256:525c1f34c5ee84ad56eeb3b6258830b1e182c958e202c3e6b7aa88c1c941250a",
        instance: "standard-2",
        enableInternet: true,
        env: {
          CSA_STUDIO_API: "https://csa-studio-api-isolated-staging.creatorsupportamravati.workers.dev",
          RENDER_RUNNER_TOKEN: token,
          RENDER_WORKER_ID: "csa-ffmpeg-staging-01",
          POLL_SECONDS: "5",
          LOG_LEVEL: "INFO"
        }
      });
      this.observeExit();
    }

    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    return Response.json({ ok: true, running: container.running, action: path.slice(1) });
  }
}
