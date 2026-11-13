import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConnectView, ChooseChats, InboxView } from "./Views";
import { HistoryImport } from "./HistoryImport";
const meta = { title: "Bridge/Screens", component: ConnectView } satisfies Meta<
  typeof ConnectView
>;
export default meta;
export const History = {
  render: () => <HistoryImport onImported={() => {}} />,
};
export const Connect: StoryObj<typeof meta> = {
  args: { busy: false, onConnect: () => {} },
};
export const ConnectionError: StoryObj<typeof meta> = {
  args: {
    busy: false,
    link: {
      status: "error",
      error: "The QR code expired. Generate a new one.",
    },
    onConnect: () => {},
  },
};
const photo =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jh0kAAAAASUVORK5CYII=";
const groups = [
  {
    id: "1",
    name: "Cosign builders",
    avatar: photo,
    allowed: true,
    preview: "See you on Thursday.",
  },
  { id: "2", name: "San Francisco", allowed: true },
  { id: "3", name: "Design & product", allowed: false },
];
export const Selection = {
  render: () => <ChooseChats groups={groups} busy={false} onSave={() => {}} />,
};
export const Conversation = {
  render: () => (
    <div className="app-shell">
      <InboxView
        groups={[...groups, { id: "dm:Maya", name: "Maya", kind: "direct" }]}
        onMembers={async () => [
          { id: "Maya", name: "Maya" },
          { id: "Alex", name: "Alex" },
        ]}
        selected="1"
        messages={[
          {
            id: "1",
            sender: "Maya",
            senderName: "Maya",
            senderAvatar: photo,
            photos: [{ id: "photo", url: photo, width: 600, height: 400 }],
            body: "Anyone around for demo night on Thursday?",
            timestamp: 1794524400000,
            outgoing: 0,
            expires: null,
          },
          {
            id: "2",
            sender: "You",
            body: "@Maya Here is the plan: https://example.com/demo",
            mentions: [
              { start: 0, length: 5, recipient: "Maya", name: "Maya" },
            ],
            previews: [
              {
                url: "https://example.com/demo",
                title: "Thursday demo night",
                description: "Schedule and details for the community.",
              },
            ],
            files: [
              {
                id: "demo",
                name: "Demo schedule.pdf",
                mime: "application/pdf",
                size: 125000,
                url: "#",
              },
            ],
            timestamp: 1794524460000,
            outgoing: 1,
            expires: null,
          },
        ]}
        busy={false}
        onSelect={() => {}}
        onManage={() => {}}
        onSend={async () => {}}
      />
    </div>
  ),
};
export const EmptyInbox = {
  render: () => (
    <div className="app-shell">
      <InboxView
        groups={[]}
        selected=""
        messages={[]}
        busy={false}
        onSelect={() => {}}
        onManage={() => {}}
        onSend={async () => {}}
      />
    </div>
  ),
};
