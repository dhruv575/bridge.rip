import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar } from "./PersonAvatar";
const meta = { title: "Coslack/People/Avatar", component: Avatar, args: { name: "Maya Chen", identity: "maya", size: 40 } } satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Initials: Story = {};
export const MissingPhoto: Story = { args: { src: "/missing-profile-photo.png" } };
export const People: Story = { render: () => <div style={{ display: "flex", gap: 12 }}>{["Maya Chen", "Alex Rivera", "Sam Patel", "Jules Lee", "Noah Park", "Ada Lovelace"].map(name => <Avatar key={name} identity={name} name={name} size={40} />)}</div> };
