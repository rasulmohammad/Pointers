import { useEffect, useState } from "react";
import { MemberApp } from "./member/MemberApp";
import { MerchantApp } from "./merchant/MerchantApp";
import { OrderPage } from "./order/OrderPage";

const isMerchantPath = () => window.location.pathname.startsWith("/merchant");

export default function App() {
  // Follows navigate() in src/nav.ts and the back button, so switching apps needs no reload.
  const [merchant, setMerchant] = useState(isMerchantPath);
  useEffect(() => {
    const onPop = () => setMerchant(isMerchantPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // The order-ahead page opens from a text link. It needs no sign-in.
  if (window.location.pathname === "/order") return <OrderPage />;
  return merchant ? <MerchantApp /> : <MemberApp />;
}
