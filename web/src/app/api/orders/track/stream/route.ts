import { GET as trackOrder } from "../route";
import { getUserId } from "../../../../../lib/auth";

export const maxDuration = 60;

export async function GET(request: Request) {
  const userId = await getUserId(request);

  if (!userId) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const initial = await trackOrder(request);

  if (!initial.ok) return initial;

  const first = await initial.json();
  const encoder = new TextEncoder();
  let stopped = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => {
        if (!stopped) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify(data)}\n\n`
            )
          );
        }
      };

      try {
        let current = first;
        let previous = "";

        for (let i = 0; i < 10 && !stopped; i++) {
          if (request.signal.aborted) break;

          if (i > 0) {
            const response = await trackOrder(request);

            if (!response.ok) {
              send({ type: "error", message: "Tracking unavailable" });
              break;
            }

            current = await response.json();
          }

          const key = JSON.stringify(current);

          if (key !== previous) {
            send({ type: "order_update", order: current });
            previous = key;
          } else {
            send({ type: "heartbeat" });
          }

          if (["DELIVERED", "CANCELLED"].includes(current.status)) {
            break;
          }

          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      } catch {
        send({ type: "error", message: "Tracking interrupted" });
      } finally {
        if (!stopped) controller.close();
      }
    },

    cancel() {
      stopped = true;
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store",
      "X-Accel-Buffering": "no"
    }
  });
}
