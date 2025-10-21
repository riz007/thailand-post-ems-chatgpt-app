import { baseURL } from "@/baseUrl";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { normalizeTpResponse, trackByBarcode } from "../lib/thailandpost";

const getAppsSdkCompatibleHtml = async (baseUrl: string, path: string) => {
  const result = await fetch(`${baseUrl}${path}`);
  return await result.text();
};

type ContentWidget = {
  id: string;
  title: string;
  templateUri: string;
  invoking: string;
  invoked: string;
  html: string;
  description: string;
  widgetDomain: string;
};

function widgetMeta(widget: ContentWidget) {
  return {
    "openai/outputTemplate": widget.templateUri,
    "openai/toolInvocation/invoking": widget.invoking,
    "openai/toolInvocation/invoked": widget.invoked,
    "openai/widgetAccessible": false,
    "openai/resultCanProduceWidget": true,
  } as const;
}

const handler = createMcpHandler(async (server) => {
  const htmlHome = await getAppsSdkCompatibleHtml(baseURL, "/");
  const contentWidget: ContentWidget = {
    id: "show_content",
    title: "Show Content",
    templateUri: "ui://widget/content-template.html",
    invoking: "Loading content...",
    invoked: "Content loaded",
    html: htmlHome,
    description: "Displays the homepage content",
    widgetDomain: "https://nextjs.org/docs",
  };
  server.registerResource(
    "content-widget",
    contentWidget.templateUri,
    {
      title: contentWidget.title,
      description: contentWidget.description,
      mimeType: "text/html+skybridge",
      _meta: {
        "openai/widgetDescription": contentWidget.description,
        "openai/widgetPrefersBorder": true,
      },
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/html+skybridge",
          text: `<html>${contentWidget.html}</html>`,
          _meta: {
            "openai/widgetDescription": contentWidget.description,
            "openai/widgetPrefersBorder": true,
            "openai/widgetDomain": contentWidget.widgetDomain,
          },
        },
      ],
    })
  );

  // register tracker widget resource (renders our /tracker page)
  const htmlTracker = await getAppsSdkCompatibleHtml(baseURL, "/tracker");
  const trackerWidget: ContentWidget = {
    id: "tracker_widget",
    title: "Thailand Post Tracker",
    templateUri: "ui://widget/tracker.html",
    invoking: "Fetching tracking info...",
    invoked: "Tracking loaded",
    html: htmlTracker,
    description: "Track Thailand Post parcels",
    widgetDomain: "https://track.thailandpost.co.th",
  };

  server.registerResource(
    "tracker-widget",
    trackerWidget.templateUri,
    {
      title: trackerWidget.title,
      description: trackerWidget.description,
      mimeType: "text/html+skybridge",
      _meta: {
        "openai/widgetDescription": trackerWidget.description,
        "openai/widgetPrefersBorder": true,
        "openai/widgetDomain": trackerWidget.widgetDomain,
      },
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/html+skybridge",
          text: `<html>${trackerWidget.html}</html>`,
          _meta: {
            "openai/widgetDescription": trackerWidget.description,
            "openai/widgetPrefersBorder": true,
            "openai/widgetDomain": trackerWidget.widgetDomain,
          },
        },
      ],
    })
  );

  // register the tracker tool
  server.registerTool(
    "track_thailand_post",
    {
      title: "Track Thailand Post parcel",
      description: "Track a Thailand Post parcel by its barcode / tracking number",
      inputSchema: {
        barcode: z.string().describe("13-digit Thailand Post tracking barcode"),
      },
      _meta: widgetMeta(trackerWidget),
    },
    async ({ barcode }) => {
      // Server-side call to Thailand Post
      const clean = String(barcode).trim().toUpperCase();
      try {
        const raw = await trackByBarcode([clean]);
        const items = normalizeTpResponse(raw);

        return {
          content: [
            {
              type: "text",
              text: `Tracking result for ${clean}`,
            },
          ],
          structuredContent: {
            barcode: clean,
            items,
            raw,
            timestamp: new Date().toISOString(),
          },
          _meta: widgetMeta(trackerWidget),
        };
      } catch (err: any) {
        return {
          content: [
            {
              type: "text",
              text: `Error tracking ${clean}: ${err?.message ?? "unknown"}`,
            },
          ],
          structuredContent: {
            barcode: clean,
            error: String(err?.message ?? err),
            timestamp: new Date().toISOString(),
          },
          _meta: widgetMeta(trackerWidget),
        };
      }
    }
  );
});

export const GET = handler;
export const POST = handler;
