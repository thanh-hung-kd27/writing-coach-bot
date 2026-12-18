import agentEngine from '../agentEngine.js';

const { getAgentCatalogPayload, runAgentStream, testAiConnection } = agentEngine;

export const maxDuration = 60;

export async function GET() {
  return Response.json(getAgentCatalogPayload(), {
    status: 200,
    headers: {
      'Cache-Control': 'no-store'
    }
  });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (body && body.action === 'test-connection') {
    const result = await testAiConnection(body.connection);
    return Response.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' }
    });
  }

  const messages = Array.isArray(body?.messages) ? body.messages : [];
  if (!messages.length) {
    return Response.json(
      { error: 'Vui lòng nhập nội dung yêu cầu cho AI Agent.' },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const emit = (eventObj) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(eventObj)}\n`));
        } catch {
          closed = true;
        }
      };

      try {
        await runAgentStream({
          agent: body.agent,
          context: body.context,
          messages,
          connection: body.connection,
          abortSignal: request.signal,
          emit
        });
      } catch (err) {
        console.error('[api/agent] stream error:', err?.message || err);
        emit({ type: 'error', message: err?.message || 'Internal Server Error' });
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no'
    }
  });
}
