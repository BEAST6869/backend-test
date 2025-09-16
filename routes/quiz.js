const { Router } = require("express");
const { z } = require("zod");
const { QuizQuestionModel, QuizAttemptModel } = require("../db");
const geminiService = require("../services/geminiService");
const { userAuth } = require("../middlewares/user");

const quizRouter = Router();

// GET /api/quiz/:quizType - Get all questions for specified quiz type
quizRouter.get("/:quizType", async (req, res) => {
    try {
        const { quizType } = req.params;

        // Validate quiz type
        if (!['class10', 'class12'].includes(quizType)) {
            return res.status(400).json({
                message: "Invalid quiz type. Must be 'class10' or 'class12'"
            });
        }

        // Fetch questions from database
        const questions = await QuizQuestionModel.find({ quizType }).select('-__v');

        if (questions.length === 0) {
            return res.status(404).json({
                message: `No questions found for ${quizType} quiz`
            });
        }

        res.json({
            message: `${quizType} quiz questions retrieved successfully`,
            count: questions.length,
            questions: questions
        });

    } catch (error) {
        console.error('Error fetching quiz questions:', error);
        res.status(500).json({
            message: "Internal server error while fetching quiz questions"
        });
    }
});

// POST /api/quiz/class10/submit - Submit Class 10 quiz
quizRouter.post("/class10/submit", userAuth, async (req, res) => {
    try {
        const bodySchema = z.object({
            answers: z.array(z.string()).min(1, "At least one answer is required")
        });

        const parsedBody = bodySchema.safeParse(req.body);

        if (!parsedBody.success) {
            return res.status(400).json({
                message: "Invalid request body",
                errors: parsedBody.error.errors
            });
        }

        const { answers } = parsedBody.data;
        const userId = req.userId;

        // Process quiz with Gemini AI
        const aiResult = await geminiService.processClass10Quiz(answers);

        // Optionally save quiz attempt to database
        try {
            await QuizAttemptModel.create({
                userId: userId,
                quizType: 'class10',
                answers: answers,
                result: {
                    recommendedStream: aiResult.recommendedStream,
                    aiInsights: aiResult.aiInsights
                }
            });
        } catch (saveError) {
            console.error('Error saving quiz attempt:', saveError);
            // Continue anyway, don't fail the response
        }

        res.json({
            message: "Class 10 quiz processed successfully",
            recommendedStream: aiResult.recommendedStream,
            aiInsights: aiResult.aiInsights
        });

    } catch (error) {
        console.error('Error processing Class 10 quiz:', error);
        res.status(500).json({
            message: "Internal server error while processing quiz",
            recommendedStream: "Unknown",
            aiInsights: "AI insights not available at the moment."
        });
    }
});

// POST /api/quiz/class12/submit - Submit Class 12 quiz
quizRouter.post("/class12/submit", userAuth, async (req, res) => {
    try {
        const bodySchema = z.object({
            answers: z.array(z.string()).min(1, "At least one answer is required"),
            stream: z.string().min(1, "Current stream is required")
        });

        const parsedBody = bodySchema.safeParse(req.body);

        if (!parsedBody.success) {
            return res.status(400).json({
                message: "Invalid request body",
                errors: parsedBody.error.errors
            });
        }

        const { answers, stream } = parsedBody.data;
        const userId = req.userId;

        // Process quiz with Gemini AI
        const aiResult = await geminiService.processClass12Quiz(answers, stream);

        // Optionally save quiz attempt to database
        try {
            await QuizAttemptModel.create({
                userId: userId,
                quizType: 'class12',
                answers: answers,
                result: {
                    recommendedStream: aiResult.recommendedStream,
                    topCourses: aiResult.topCourses,
                    aiInsights: aiResult.aiInsights
                }
            });
        } catch (saveError) {
            console.error('Error saving quiz attempt:', saveError);
            // Continue anyway, don't fail the response
        }

        res.json({
            message: "Class 12 quiz processed successfully",
            recommendedStream: aiResult.recommendedStream,
            topCourses: aiResult.topCourses || [],
            aiInsights: aiResult.aiInsights
        });

    } catch (error) {
        console.error('Error processing Class 12 quiz:', error);
        res.status(500).json({
            message: "Internal server error while processing quiz",
            recommendedStream: "Unknown",
            topCourses: [],
            aiInsights: "AI insights not available at the moment."
        });
    }
});

// GET /api/quiz/attempts - Get user's quiz attempts (optional feature)
quizRouter.get("/attempts", userAuth, async (req, res) => {
    try {
        const userId = req.userId;
        const attempts = await QuizAttemptModel.find({ userId })
            .sort({ timestamp: -1 })
            .select('-answers') // Don't return answers for privacy
            .limit(10);

        res.json({
            message: "Quiz attempts retrieved successfully",
            attempts: attempts
        });

    } catch (error) {
        console.error('Error fetching quiz attempts:', error);
        res.status(500).json({
            message: "Internal server error while fetching quiz attempts"
        });
    }
});

module.exports = quizRouter;
