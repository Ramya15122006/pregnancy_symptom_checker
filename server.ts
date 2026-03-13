import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for Fast2SMS
  app.post("/api/send-sms", async (req, res) => {
    const { numbers, message } = req.body;
    const apiKey = process.env.FAST2SMS_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ 
        return: false, 
        message: "API Key not configured on server" 
      });
    }

    try {
      const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          "authorization": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          route: "q",
          message: message,
          language: "english",
          numbers: numbers
        })
      });

      const data = await response.json();
      res.json(data);
    } catch (error) {
      console.error("Fast2SMS API Error:", error);
      res.status(500).json({ 
        return: false, 
        message: "Failed to connect to SMS provider" 
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
