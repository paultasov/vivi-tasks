import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./ui-kit-theme.css";
import "./refinements.css";
import "./tasks.css";
import { CommentProvider } from "../features/commenting";
import { TasksPage } from "../pages/tasks";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CommentProvider>
      <TasksPage />
    </CommentProvider>
  </StrictMode>,
);
