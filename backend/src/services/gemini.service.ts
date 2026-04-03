import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config();

// Initialize the Gemini API using your secret key
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY as string);

export const analyzeFeedback = async (title: string, description: string) => {
  try {
    // Using gemini-1.5-flash as requested in the assignment
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    // The structured prompt instructing the AI how to behave
    const prompt = `
      Analyse this product feedback. Return ONLY valid JSON with these exact fields:
      - "category": string ("Bug", "Feature Request", "Improvement", or "Other")
      - "sentiment": string ("Positive", "Neutral", or "Negative")
      - "priority_score": number (1 to 10)
      - "summary": string (a short 1-sentence summary)
      - "tags": array of 3 relevant string tags

      Feedback Title: "${title}"
      Feedback Description: "${description}"
    `;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    
    // Clean up the text in case Gemini adds markdown formatting like ```json ... ```
    const cleanedText = text.replace(/```json/g, '').replace(/```/g, '').trim();
    
    return JSON.parse(cleanedText);
  } catch (error) {
    console.error("Gemini AI Error:", error);
    return null; // Return null if AI fails so the database save can still happen
  }
};

export const generateWeeklySummary = async (feedbacks: any[]) => {
  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    
    // Prepare the data for the AI to read
    const feedbackText = feedbacks.map(f => `- ${f.category}: ${f.title}`).join('\n');

    const prompt = `
      You are an expert product manager. I will give you a list of product feedback from the last 7 days.
      Write a concise, 2-to-3 sentence summary highlighting the top themes or most urgent issues.
      Return ONLY the summary text, no formatting or JSON.
      
      Feedback Data:
      ${feedbackText}
    `;

    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    console.error("Gemini Summary Error:", error);
    return "Not enough data or AI is currently unavailable.";
  }
};