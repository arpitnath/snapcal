import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok", timestamp: new Date().toISOString() };
  }

  @Get("gateway")
  async gatewayHealth() {
    try {
      const res = await fetch("http://127.0.0.1:18789/", {
        method: "GET",
        signal: AbortSignal.timeout(5000),
      });
      return {
        status: res.ok ? "ok" : "degraded",
        gatewayStatus: res.status,
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        status: "unavailable",
        message: "OpenClaw gateway not reachable",
        timestamp: new Date().toISOString(),
      };
    }
  }
}
