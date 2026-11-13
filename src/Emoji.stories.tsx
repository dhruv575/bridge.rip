import type { Meta, StoryObj } from "@storybook/react-vite";
import { Emoji, EmojiText } from "./Emoji";

const meta = {
  title: "Coslack/Emoji",
  component: Emoji,
  decorators: [(Story) => <div style={{ padding: 32, fontSize: 28 }}><Story /></div>],
} satisfies Meta<typeof Emoji>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reactions: Story = {
  args: { children: "👍❤️😂🎉🙏👀🔥✅" },
};

export const InMessage: Story = {
  args: { children: "👋" },
  render: () => <EmojiText>Nice work 👏 this feels much better 🔥</EmojiText>,
};
