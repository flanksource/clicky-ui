import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileDropzone, type FileUploadContext } from "./FileDropzone";

const meta = {
  title: "Components/FileDropzone",
  component: FileDropzone,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Drag-and-drop or click-to-browse picker that also runs the uploads. The host supplies `upload(file, { onProgress, signal })`; the dropzone shows per-file progress, Cancel (aborts `signal`), per-file success and error, Retry per file, and \"Retry failed\" for failed uploads only. Files are checked against `accept` and `maxSize` before `upload` is called.",
      },
    },
  },
  argTypes: {
    upload: { control: false },
    onUploaded: { control: false },
  },
} satisfies Meta<typeof FileDropzone>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A simulated upload that takes ~2s, reports progress, honours cancel, and fails for files named `fail*`. */
function simulatedUpload(file: File, { onProgress, signal }: FileUploadContext): Promise<string> {
  return new Promise((resolve, reject) => {
    let sent = 0;
    const timer = setInterval(() => {
      sent += 0.1;
      onProgress(sent);
      if (file.name.startsWith("fail") && sent >= 0.5) {
        clearInterval(timer);
        reject(new Error("503 from storage: try again"));
      } else if (sent >= 1) {
        clearInterval(timer);
        resolve(`doc-${file.name}`);
      }
    }, 200);
    signal.addEventListener("abort", () => {
      clearInterval(timer);
      reject(new DOMException("Upload cancelled", "AbortError"));
    });
  });
}

export const Default: Story = {
  args: { upload: simulatedUpload },
  render: (args) => (
    <div className="max-w-xl">
      <FileDropzone {...args} />
    </div>
  ),
};

export const ConstrainedToStatements: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Only PDFs and CSVs up to 5 MB. Other files are listed with the reason and never reach `upload`. Name a file `fail.pdf` to see an upload error and the retry controls.",
      },
    },
  },
  args: { upload: simulatedUpload, accept: ".pdf,.csv", maxSize: 5 * 1024 * 1024, label: "Drop bank statements here or click to browse" },
  render: (args) => (
    <div className="max-w-xl">
      <FileDropzone {...args} />
    </div>
  ),
};

export const SingleFile: Story = {
  args: { upload: simulatedUpload, multiple: false, accept: "image/*", label: "Drop a logo or click to browse" },
  render: (args) => (
    <div className="max-w-xl">
      <FileDropzone {...args} />
    </div>
  ),
};

export const Disabled: Story = {
  args: { upload: simulatedUpload, disabled: true },
  render: (args) => (
    <div className="max-w-xl">
      <FileDropzone {...args} />
    </div>
  ),
};
