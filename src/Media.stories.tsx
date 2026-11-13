import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageMedia } from "./Media";
const image = (color: string, width = 600, height = 400) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${color}"/><circle cx="50%" cy="50%" r="70" fill="#ffffff55"/></svg>`);
const meta = {
  title: "Bridge/Media rail",
  component: MessageMedia,
  decorators: [(Story) => <div style={{ padding: 24, maxWidth: 800 }}><Story /></div>],
  args: { message: {
    photos: [
      { id: "one", url: image("#8aa8c4"), width: 600, height: 400 },
      { id: "two", url: image("#adc4aa", 300, 600), width: 300, height: 600 },
      { id: "three", url: image("#c4aca0", 1000, 300), width: 1000, height: 300 },
    ],
    files: [{ id: "file-one", photoId: "one", mime: "image/png", name: "Landscape.png", size: 1024, url: image("#8aa8c4") }],
  } },
} satisfies Meta<typeof MessageMedia>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Photos: Story = {};
export const SmallImage: Story = { args: { message: { photos: [{ id: "small", url: image("#c4aca0", 80, 60), width: 80, height: 60 }] } } };
export const Phone: Story = { decorators: [(Story) => <div style={{ width: 300 }}><Story /></div>] };
export const MixedMedia: Story = { args: { message: { ...meta.args.message, files: [...meta.args.message.files,
  { id: "video", mime: "video/mp4", name: "Walkthrough.mp4", size: 4096, url: "/fixture-video.mp4" },
  { id: "audio", mime: "audio/mpeg", name: "Voice note.mp3", size: 1024, url: "/fixture-audio.mp3" },
  { id: "document", mime: "application/pdf", name: "Notes.pdf", size: 1024, url: "/fixture.pdf" },
] } } };
export const Documents: Story = { args: { message: { photos: [], files: [
  { id: "pdf", mime: "application/pdf", name: "Launch brief.pdf", size: 842000, url: "/fixture.pdf" },
  { id: "sheet", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "Budget.xlsx", size: 124000, url: "/fixture.xlsx" },
  { id: "archive", mime: "application/zip", name: "Brand assets.zip", size: 4200000, url: "/fixture.zip" },
  { id: "text", mime: "application/octet-stream", name: "release-notes.md", size: 3200, url: "/fixture.md" },
] } } };
