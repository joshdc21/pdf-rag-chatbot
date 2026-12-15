/**
 * Retrieval evaluation (Hit@k), ported from the original evaluate_rag.py.
 *
 * Usage:  npm run eval -- --email you@example.com [--k 3]
 *    or:  EVAL_EMAIL=you@example.com npm run eval
 *
 * The user must already have uploaded the sample PDFs in documents/.
 */
import { parseArgs } from "node:util";
import { pool } from "../src/lib/db";
import { retrieve } from "../src/lib/rag";

const testQuestions = [
  {
    question:
      "How much total funding did AI-focused healthcare startups secure in Q1 2025, and what percentage of all digital health funding did this represent?",
    expectedSource: "AI_Healthcare_Sector_Market_Report.pdf",
    expectedPage: 11,
  },
  {
    question:
      "How does the report define the concept and scope of \"Artificial Intelligence (AI) in healthcare\"?",
    expectedSource: "AI_Healthcare_Sector_Market_Report.pdf",
    expectedPage: 1,
  },
  {
    question:
      "Explain why the automation of administrative tasks (such as scheduling and billing) is considered a \"catalyst\" for improving patient care, rather than just a cost-saving measure?",
    expectedSource: "AI_Healthcare_Sector_Market_Report.pdf",
    expectedPage: 2,
  },
  {
    question:
      "How are the concept of \"rapid healthcare data expansion\" and the concept of \"data privacy/bias risks\" dynamically related to the market's growth?",
    expectedSource: "AI_Healthcare_Sector_Market_Report.pdf",
    expectedPage: 10,
  },
  {
    question:
      "What specific statistical detail does the report provide to demonstrate the vulnerability of \"anonymized\" healthcare datasets to re-identification?",
    expectedSource: "AI_Healthcare_Sector_Market_Report.pdf",
    expectedPage: 10,
  },
  {
    question:
      "According to the \"Introduction to UI/UX Design\" article, what is its exact publication date, and what is the specific university affiliation of its author, Nasrullah Hamidli?",
    expectedSource: "Introduction_to_UI_UX_Design_Key_Concept.pdf",
    expectedPage: 1,
  },
  {
    question:
      "How does the article define the concept and functional purpose of \"wireframing\" in the design toolkit?",
    expectedSource: "Introduction_to_UI_UX_Design_Key_Concept.pdf",
    expectedPage: 11,
  },
  {
    question:
      "Explain why conducting user research and testing is critical to improving the Return on Investment (ROI) of a digital product's design.",
    expectedSource: "Introduction_to_UI_UX_Design_Key_Concept.pdf",
    expectedPage: 7,
  },
  {
    question:
      "How do the distinct concepts of \"UI design\" and \"UX design\" dynamically relate to and work with each other to determine the success of a digital product?",
    expectedSource: "Introduction_to_UI_UX_Design_Key_Concept.pdf",
    expectedPage: 2,
  },
  {
    question:
      "What six specific emerging technological and design trends does the article explicitly state will shape the future of UI/UX design?",
    expectedSource: "Introduction_to_UI_UX_Design_Key_Concept.pdf",
    expectedPage: 13,
  },
  {
    question:
      "According to the article \"Pancasila as a Philosophical System,\" in what year did Pancasila officially begin serving as the basic principles and ideological framework to help the Indonesian state develop?",
    expectedSource: "Pancasila.pdf",
    expectedPage: 1,
  },
  {
    question:
      "Explain how studying philosophy systematically divides its core problem areas, and what central questions correspond to each branch.",
    expectedSource: "Pancasila.pdf",
    expectedPage: 4,
  },
  {
    question:
      "How do the concepts of Pancasila as an \"organic, hierarchical unity\" and the status of its individual \"principles\" relate to each other?",
    expectedSource: "Pancasila.pdf",
    expectedPage: 5,
  },
  {
    question:
      "How does the article define Sastrapradetdja’s concept of \"ideology\" when viewed in a narrow sense?",
    expectedSource: "Pancasila.pdf",
    expectedPage: 3,
  },
  {
    question:
      "What specific metaphor did Muhammad Yamin use in 1958 to reject the idea that the five principles of Pancasila are merely a random collection of good things?",
    expectedSource: "Pancasila.pdf",
    expectedPage: 5,
  }
];

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, k: { type: "string", default: "3" } },
  });
  const email = (values.email ?? process.env.EVAL_EMAIL ?? "").trim().toLowerCase();
  const k = Number(values.k);
  if (!email) throw new Error("Pass --email <user email> or set EVAL_EMAIL");

  const { rows } = await pool.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
  if (!rows[0]) throw new Error(`No user with email ${email}`);
  const userId = rows[0].id;
  console.log(`Evaluating as: ${email}`);
  console.log(`User ID: ${userId}`);

  let hits = 0;
  for (const [i, test] of testQuestions.entries()) {
    console.log(`\n${"=".repeat(70)}`);
    console.log(`Question ${i + 1}/${testQuestions.length}`);
    console.log(test.question);

    const results = await retrieve(test.question, userId, k);
    const hit = results.some((r) => r.source === test.expectedSource && r.page === test.expectedPage);

    if (hit) {
      hits++;
      console.log("PASS");
    } else {
      console.log("FAIL");
      console.log(`Expected: ${test.expectedSource}, Page ${test.expectedPage}`);
      if (results.length === 0) console.log("Retrieved: NOTHING");
      else {
        console.log("Retrieved:");
        results.forEach((r, rank) =>
          console.log(`  ${rank + 1}. ${r.source}, Page ${r.page}, Similarity: ${r.similarity.toFixed(4)}`),
        );
      }
    }
  }

  const score = hits / testQuestions.length;
  console.log(`\n${"=".repeat(70)}`);
  console.log(`Hit@${k}: ${hits}/${testQuestions.length} = ${(score * 100).toFixed(2)}%`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
