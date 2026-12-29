import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConnectionSignInStatusView } from "./ConnectionSignIn";

const meta = {
  title: "Connections/ConnectionSignIn",
  component: ConnectionSignInStatusView,
  args: { view: { state: "signed_in", user: "ada@example.com" }, onSignIn: () => {}, onCheck: () => {}, onCancel: () => {} },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          "The login a picked connection uses, shown under the picker of a `format: connection` field whose form has a `connectionApiBase`. A connection that uses no login shows nothing. The sign-in page opens in another tab, and the field follows it until it is finished.",
      },
    },
  },
} satisfies Meta<typeof ConnectionSignInStatusView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignedIn: Story = {};

export const Required: Story = {
  args: {
    view: { state: "required", message: "Your login has expired or was revoked", command: "faro auth login --server https://beta.example.com/api" },
  },
};

export const Pending: Story = { args: { view: { state: "pending", url: "https://beta.example.com/authorize" } } };

export const Failed: Story = { args: { view: { state: "failed", message: "login timed out" } } };

export const Unknown: Story = { args: { view: { state: "unknown", message: "dial tcp: no route to host" } } };
