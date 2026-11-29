/**
 * A stand-in profile schema for tests.
 *
 * The real document is generated from commons-db's Go types and injected by the
 * host, so it is not available here — and asserting its contents from this
 * package would test commons-db's generator, not this code. What these tests
 * own is the mechanics on top of a schema: which properties a projection picks,
 * which of them stay required, and what a provider's options resolve to. This
 * fixture is deliberately small enough to read, and its expected projections are
 * obvious by inspection rather than copied from the code under test.
 */

import type { JsonSchemaConditional } from "../../components/json-schema-form-types";
import type { ProfileSchema } from "../profileApi";
import processorsSchema from "../processor/processorsSchema.fixture.json";

export const testProfileSchema: ProfileSchema = {
  type: "object",
  required: ["profile", "provider"],
  properties: {
    profile: { type: "string" },
    namespace: { type: "string" },
    query: { type: "string" },
    params: {
      type: "array",
      "x-clicky-component": "test-params",
      "x-item": {
        title: ["label", "name"],
        glyph: "type",
        noun: "parameter",
        nounPlural: "parameters",
      },
      items: {
        type: "object",
        "x-clicky-component": "test-param",
        properties: {
          name: { type: "string", title: "Name" },
          label: { type: "string", title: "Label" },
          type: {
            type: "string",
            title: "Type",
            enum: ["string", "list"],
          },
        },
      },
    },
    processors: {
      type: "array",
      items: {
        type: "object",
        properties: {
          use: { type: "string", enum: ["example.processor"] },
        },
        // The per-type config schemas are the generated ones: the editor reads
        // the processor types it offers from them and fails without them.
        allOf: processorsSchema.items.allOf as JsonSchemaConditional[],
      },
    },
    provider: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["opensearch", "sql"] },
        connection: {
          type: "string",
          title: "Connection",
          "x-clicky-lookup": {
            url: "/api/v1/connection",
            filter: "connection",
            searchParam: "__lookup_q",
            multi: false,
            scope: {
              param: "types",
              from: "provider.type",
              map: { sql: ["postgres", "mysql"] },
            },
          },
        },
      },
    },
  },
  $defs: {
    opensearch: {
      type: "object",
      properties: {
        options: {
          type: "object",
          properties: {
            address: { type: "string", title: "Address", "x-clicky-component": "k8s-url-selector" },
            index: { type: "string", title: "Index" },
          },
        },
      },
    },
    // Options describing the documents a provider reads (x-clicky-section:
    // source) belong to the Source panel; the rest stay with the query.
    opentelemetry: {
      type: "object",
      properties: {
        options: {
          type: "object",
          properties: {
            format: { type: "string", title: "Document format", enum: ["flat", "jaeger"], "x-clicky-section": "source" },
            dateField: { type: "string", title: "Date field", "x-clicky-section": "source", "x-clicky-field-names": true },
            traceIdField: { type: "string", title: "Trace ID field", "x-clicky-section": "source", "x-clicky-field-names": true },
            statusFields: { type: "array", title: "Status fields", items: { type: "string" }, "x-clicky-section": "source", "x-clicky-field-names": true },
            unwrap: {
              type: "array",
              title: "Unwrap fields",
              "x-clicky-section": "source",
              "x-clicky-preview": "unwrap",
              items: {
                type: "object",
                required: ["field", "as"],
                properties: {
                  field: { type: "string", title: "Field", "x-clicky-field-names": true },
                  as: { type: "string", title: "As", enum: ["key_values", "json"] },
                },
              },
            },
            index: { type: "string", title: "Index" },
          },
        },
      },
    },
    // A provider whose options are not an object at all, so the resolver's
    // fallback has something real to resolve against.
    sql: { type: "object", properties: { options: { type: "string" } } },
  },
};
