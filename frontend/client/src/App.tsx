import { Toaster } from "@/components/ui/sonner";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { PageMeta } from "./components/PageMeta";
import { LanguageProvider } from "./contexts/LanguageContext";
import Home from "./pages/Home";
import About from "./pages/About";
import Privacy from "./pages/Privacy";
import Disclaimer from "./pages/Disclaimer";
import Contact from "./pages/Contact";
import Changelog from "./pages/Changelog";
import Blog from "./pages/Blog";
import BlogPost from "./pages/BlogPost";
import ImageCompress from "./pages/ImageCompress";
import JpgToPdf from "./pages/JpgToPdf";
import PdfMerge from "./pages/PdfMerge";
import PdfCompress from "./pages/PdfCompress";
import PdfToJpg from "./pages/PdfToJpg";
import MusicConverter from "./pages/MusicConverter";
import VideoConverter from "./pages/VideoConverter";
import VideoToMp3 from "./pages/VideoToMp3";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/about" component={About} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/disclaimer" component={Disclaimer} />
      <Route path="/contact" component={Contact} />
      <Route path="/changelog" component={Changelog} />
      <Route path="/blog" component={Blog} />
      <Route path="/blog/:slug" component={BlogPost} />
      <Route path="/compress" component={ImageCompress} />
      <Route path="/jpg-to-pdf" component={JpgToPdf} />
      <Route path="/pdf-merge" component={PdfMerge} />
      <Route path="/pdf-to-jpg" component={PdfToJpg} />
      <Route path="/pdf-compress" component={PdfCompress} />
      <Route path="/music" component={MusicConverter} />
      <Route path="/video" component={VideoConverter} />
      <Route path="/video-to-mp3" component={VideoToMp3} />
      <Route path="/404" component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <Toaster />
        {/* 依目前網址更新 <title>、description（lib/seo.ts） */}
        <PageMeta />
        <Router />
      </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;
