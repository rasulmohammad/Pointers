import { MemberApp } from "./member/MemberApp";
import { MerchantConsole } from "./merchant/MerchantConsole";

export default function App() {
  return location.pathname.startsWith("/merchant") ? <MerchantConsole /> : <MemberApp />;
}
