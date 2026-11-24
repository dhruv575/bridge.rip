import Svg,{Path} from "react-native-svg";
import {brandPath} from "../src/brand";
import {colors} from "../vendor/cosign-ui/src/native/tokens";
export function BrandMark({size=32}:{size?:number}) {return <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Bridge"><Path d={brandPath} fill={colors.foreground}/></Svg>;}
