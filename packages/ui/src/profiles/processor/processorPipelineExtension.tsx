import type { PostExtension } from "../../components/json-schema-form-types";
import { processorCatalog, type ProcessorSpec } from "./processorConfig";
import { ProcessorPipeline } from "./processorPipeline";

const PROCESSOR_PIPELINE_WIDGET = "processor-pipeline";

const processorPipelinePost: PostExtension = (field, nodes, ctx) => {
  if (field.schema["x-clicky-component"] !== PROCESSOR_PIPELINE_WIDGET)
    return nodes;
  const catalog = processorCatalog(field.schema);
  const steps = Array.isArray(field.value)
    ? (field.value as ProcessorSpec[])
    : [];
  return {
    label: nodes.label,
    value: (
      <ProcessorPipeline
        steps={steps}
        catalog={catalog}
        onChange={(next) => field.onChange(next)}
        profile={ctx?.rootValue}
      />
    ),
  };
};

export const processorPipelineFormExtensions = {
  post: [processorPipelinePost],
};
