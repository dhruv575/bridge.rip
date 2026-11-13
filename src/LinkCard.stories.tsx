import type { Meta, StoryObj } from "@storybook/react-vite";
import { LinkCard } from "./RichMessage";
const meta={title:"Coslack/Link cards",component:LinkCard,args:{messageId:"sample",preview:{url:"https://coslack.co",title:"Coslack",description:"Your Signal conversations, thoughtfully organized.",image:"/og-image.png"}},decorators:[(Story)=><div style={{padding:24,maxWidth:650}}><Story /></div>]} satisfies Meta<typeof LinkCard>;
export default meta;
type Story=StoryObj<typeof meta>;
export const OpenGraph:Story={};
export const Fetching:Story={args:{preview:{url:"https://example.com",title:""}}};

