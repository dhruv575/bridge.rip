import type { Meta, StoryObj } from "@storybook/react-vite";
import { LoadingRows } from "./LoadingRows";
const meta = {title:"Coslack/Loading",component:LoadingRows,decorators:[(Story)=><div className="tools-page"><Story /></div>]} satisfies Meta<typeof LoadingRows>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Messages:Story={args:{label:"Loading messages"}};
export const People:Story={args:{kind:"people",label:"Loading people"}};
