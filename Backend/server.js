require("dotenv").config();
const express = require("express");

const app = express();

// Allow JSON data
app.use(express.json());

// Enable CORS so frontend can connect to backend
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
});

// Student profile
let student = {
    name: "",
    language: "English"
};

// Home route
app.get("/", (req, res) => {
    res.send("Welcome to LearnMate AI Backend!");
});

// Save student profile
app.post("/profile", (req, res) => {
    const { name, language } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({
            message: "Student name is required"
        });
    }

    student.name = name.trim();
    student.language = language || "English";

    res.json({
        message: "Profile updated successfully!",
        profile: student
    });
});

// Get student profile
app.get("/profile", (req, res) => {
    res.json(student);
});
// Gemini AI Doubt Assistant
app.post("/ask-ai", async (req, res) => {
    try {
        const { question } = req.body;

        if (!question || !question.trim()) {
            return res.status(400).json({
                message: "Please enter a question."
            });
        }

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                message: "Gemini API key is missing."
            });
        }

        const { GoogleGenAI } = await import("@google/genai");

        const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });

        const response = await ai.models.generateContent({
            model: "gemini-3.8-flash",
            contents: question
        });

        res.json({
            answer: response.text
        });

    } catch (error) {
        console.error("Gemini error:", error);

        res.status(500).json({
            message: "Unable to get an AI answer. Please try again."
        });
    }
});

// Start server
const PORT = 5000;

app.listen(PORT, () => {
    console.log(`LearnMate server running on port ${PORT}`);
});