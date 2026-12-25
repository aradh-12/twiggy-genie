import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error("Gemini API key is missing");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

try {
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    contents: "Introduce yourself as Twiggy Genie, a food ordering assistant, in one sentence.",
  });

  console.log("Gemini API connected successfully");
  console.log("AI response:", response.text);
} catch (error) {
  console.error("Gemini API test failed:", error.status ?? error.name);
  process.exitCode = 1;
}