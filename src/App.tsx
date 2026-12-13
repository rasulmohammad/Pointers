import { useEffect, useState } from "react";
import { MemberApp } from "./member/MemberApp";
import { MerchantApp } from "./merchant/MerchantApp";

const isMerchantPath = () => window.location.pathname.startsWith("/merchant");

export default function App() {
  // Follows navigate() in src/nav.ts and the back button, so switching apps needs no reload.
  const [merchant, setMerchant] = useState(isMerchantPath);
  useEffect(() => {
    const onPop = () => setMerchant(isMerchantPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return merchant ? <MerchantApp /> : <MemberApp />;
}
