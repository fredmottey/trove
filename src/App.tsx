import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import IosApp from "./trove/IosApp";
import { isIOS } from "./trove/target";
import Trove from "./trove/Trove";
// By default queries and saves pause silently while offline. "always" lets them
// fail instead, so each screen can say what happened and offer a retry.
const client = new QueryClient({
  defaultOptions: {
    queries: { networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});
export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>{isIOS ? <IosApp /> : <Trove />}</BrowserRouter>
    </QueryClientProvider>
  );
}
