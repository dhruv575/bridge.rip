import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { MessageActions } from "./MessageActions";
const meta = {
  title: "Bridge/Message actions",
  component: MessageActions,
  args: {
    message: {
      id: "sample",
      sender: "Maya",
      senderName: "Maya",
      body: "The prototype is ready for Thursday. Let me know what you think.",
      timestamp: 1794524400000,
      outgoing: 0,
      expires: null,
      reactions: [
        { emoji: "\u{1f44d}", count: 2, mine: false, people: ["Alex", "Sam"] },
      ],
    },
    onReact: fn(async () => {}),
    onReply: fn(),
    onSave: fn(async () => {}),
  },
  decorators: [
    (Story) => (
      <div style={{ padding: 40, maxWidth: 720 }}>
        <article className="slack-message message" tabIndex={0}>
          <div className="slack-message-content">
            <div className="message-meta">
              <strong>Maya</strong>
              <time>10:42 AM</time>
            </div>
            <p>
              The prototype is ready for Thursday. Let me know what you think.
            </p>
            <Story />
          </div>
        </article>
      </div>
    ),
  ],
} satisfies Meta<typeof MessageActions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const HoverToolbar: Story = {
  play: async ({ canvas, canvasElement, args }) => {
    await userEvent.hover(canvasElement.querySelector("article")!);
    await userEvent.click(
      canvas.getByRole("button", { name: "React to message" }),
    );
    const dialog = within(document.body).getByRole("dialog", {
      name: "Choose a reaction",
    });
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: "React \u{1f44d}",
      }),
    );
    await expect(args.onReact).toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: "Reply" }));
    await expect(args.onReply).toHaveBeenCalled();
  },
};
export const SavedMessage: Story = {
  args: { message: { ...meta.args.message, saved: true } },
};
export const ReactionError: Story = {
  args: {
    onReact: fn(async () => {
      throw Error(
        "Reaction delivery unconfirmed. Check Signal before trying again.",
      );
    }),
  },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.hover(canvasElement.querySelector("article")!);
    await userEvent.click(
      canvas.getByRole("button", { name: "React to message" }),
    );
    await userEvent.click(
      within(document.body).getByRole("button", {
        name: "React \u{1f44d}",
      }),
    );
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "Reaction delivery unconfirmed",
    );
  },
};
