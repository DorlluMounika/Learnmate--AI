const $ = (id) => document.getElementById(id);
const STORAGE = { syllabus: "learnmate_syllabus_v1", tasks: "learnmate_tasks_v1", quizzes: "learnmate_quizzes_v1", name: "learnmate_name_v1" };
let syllabus = read(STORAGE.syllabus, []);
let tasks = read(STORAGE.tasks, []);
let quizAttempts = read(STORAGE.quizzes, 0);

function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function save(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function toast(message) { const el = $("toast"); el.textContent = message; el.classList.add("show"); setTimeout(() => el.classList.remove("show"), 2400); }

function navigate(page) {
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === `page-${page}`));
  document.querySelectorAll(".nav-link[data-page]").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  const active = document.querySelector(`#page-${page}`);
  $("pageName").textContent = active ? ({home:"Home",syllabus:"My Syllabus",assistant:"AI Doubt Assistant",notes:"Smart Notes",quiz:"Practice Quiz",planner:"Study Planner",settings:"Settings"}[page] || "Home") : "Home";
  $("sidebar").classList.remove("open");
  window.scrollTo({top:0, behavior:"smooth"});
  if (page === "home") updateDashboard();
}
document.querySelectorAll("[data-page]").forEach(btn => btn.addEventListener("click", e => { e.preventDefault(); navigate(btn.dataset.page); }));
document.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.go)));
$("topHome").addEventListener("click", () => navigate("home"));
$("menuToggle").addEventListener("click", () => $("sidebar").classList.toggle("open"));

const now = new Date();
$("todayLabel").textContent = now.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
$("welcomeDate").textContent = now.toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric"});

function updateDashboard() {
  $("topicCount").textContent = syllabus.length;
  $("taskCount").textContent = tasks.filter(t => t.done).length;
  $("quizCount").textContent = quizAttempts;
  const name = localStorage.getItem(STORAGE.name) || "Student";
  const heading = document.querySelector(".hero h1");
  if (heading) heading.setAttribute("aria-label", `Welcome ${name}. Learn without fear. Learn with AI.`);
}
function renderSyllabus() {
  const list = $("syllabusList");
  if (!syllabus.length) { list.className = "item-list empty-state"; list.textContent = "No topics added yet. Add your first topic above."; }
  else { list.className = "item-list"; list.innerHTML = ""; syllabus.forEach((item,i) => {
    const row = document.createElement("div"); row.className = "saved-item";
    const copy = document.createElement("div"); copy.className = "item-copy";
    const title = document.createElement("strong"); title.textContent = item.topic;
    const sub = document.createElement("small"); sub.textContent = item.subject + (item.notes ? " · " + item.notes : "");
    copy.append(title,sub); const del = document.createElement("button"); del.className = "delete-btn"; del.textContent = "Delete"; del.setAttribute("aria-label","Delete topic");
    del.addEventListener("click",()=>{syllabus.splice(i,1);save(STORAGE.syllabus,syllabus);renderSyllabus();updateDashboard();toast("Topic deleted.");});
    row.append(copy,del); list.append(row);
  }); }
  updateDashboard();
}
$("syllabusForm").addEventListener("submit", e => {
  e.preventDefault();
  syllabus.push({subject:$("syllabusSubject").value.trim(),topic:$("syllabusTopic").value.trim(),notes:$("syllabusNotes").value.trim()});
  save(STORAGE.syllabus,syllabus); e.target.reset(); renderSyllabus(); toast("Syllabus topic saved.");
});
$("clearSyllabus").addEventListener("click",()=>{if(!syllabus.length)return toast("There are no topics to clear.");if(confirm("Delete all saved syllabus topics?")){syllabus=[];save(STORAGE.syllabus,syllabus);renderSyllabus();toast("Syllabus cleared.");}});

async function callAI({mode,subject,topic="",question="",style=""}, output) {
  output.classList.add("loading"); output.textContent = "✦ LearnMate is preparing your response...";
  const promptQuestion = mode === "notes" ? `Create ${style} for ${topic}. Use headings, definitions and examples.` :
    mode === "quiz" ? `Create exactly 5 multiple-choice questions about ${topic}. Return ONLY valid JSON array. Each item must have keys question, options (array of 4 strings), answer (0-based option index), explanation.` :
    question;
  try {
    const response = await fetch("http://localhost:8080/api/ai/ask", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({course:"College student",subject,topic,syllabus:syllabus.filter(x=>x.subject.toLowerCase()===subject.toLowerCase()).map(x=>x.topic).join(", "),mode,question:promptQuestion})
    });
    const data = await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error || `Server returned ${response.status}`);
    if(!data.answer) throw new Error("The backend returned an empty answer.");
    output.classList.remove("loading");
    return data.answer;
  } catch(err) {
    output.classList.remove("loading");
    throw new Error(err.message.includes("Failed to fetch") ? "Cannot reach the Java backend. Start your Spring Boot app on http://localhost:8080, then try again." : err.message);
  }
}
$("askButton").addEventListener("click", async () => {
  const subject=$("askSubject").value.trim(), question=$("askQuestion").value.trim(), out=$("askResponse");
  if(!subject || !question) return toast("Enter a subject and your question first.");
  $("askButton").disabled=true;
  try { const answer=await callAI({mode:"chat",subject,question},out); out.textContent=answer; $("connectionStatus").textContent="Backend responded successfully."; }
  catch(e){out.textContent="Could not get an AI response.\n\n"+e.message; $("connectionStatus").textContent="Backend connection failed. Check that Java server is running.";}
  finally{$("askButton").disabled=false;}
});
$("notesButton").addEventListener("click", async () => {
  const subject=$("notesSubject").value.trim(), topic=$("notesTopic").value.trim(), out=$("notesResponse");
  if(!subject||!topic)return toast("Enter both subject and topic.");
  $("notesButton").disabled=true;
  try{out.textContent=await callAI({mode:"notes",subject,topic,style:$("notesStyle").selectedOptions[0].text},out);}
  catch(e){out.textContent="Could not generate notes.\n\n"+e.message;}
  finally{$("notesButton").disabled=false;}
});

let activeQuiz = [];
$("quizGenerate").addEventListener("click", async () => {
  const subject=$("quizSubject").value.trim(), topic=$("quizTopic").value.trim(), area=$("quizArea");
  if(!subject||!topic)return toast("Enter both subject and topic.");
  $("quizGenerate").disabled=true; area.textContent="Creating your quiz...";
  try {
    const raw=await callAI({mode:"quiz",subject,topic},area);
    const cleaned=raw.replace(/```json|```/g,"").trim();
    const start=cleaned.indexOf("["); const end=cleaned.lastIndexOf("]");
    if(start<0||end<start) throw new Error("AI did not return quiz JSON. Please try again.");
    activeQuiz=JSON.parse(cleaned.slice(start,end+1));
    if(!Array.isArray(activeQuiz)||!activeQuiz.length) throw new Error("No quiz questions were returned.");
    renderQuiz();
  } catch(e) { area.textContent="Could not create quiz.\n\n"+e.message; }
  finally{$("quizGenerate").disabled=false;}
});
function renderQuiz(){
  const area=$("quizArea"); area.innerHTML="";
  activeQuiz.forEach((q,i)=>{
    const card=document.createElement("div");card.className="question-card";
    const title=document.createElement("strong");title.textContent=`${i+1}. ${q.question}`;card.append(title);
    (q.options||[]).forEach((option,j)=>{
      const label=document.createElement("label");label.className="option";
      const radio=document.createElement("input");radio.type="radio";radio.name=`q${i}`;radio.value=j;
      label.append(radio,document.createTextNode(option));card.append(label);
    });
    area.append(card);
  });
  const submit=document.createElement("button");submit.className="primary-btn";submit.textContent="Submit answers";submit.addEventListener("click",gradeQuiz);area.append(submit);
}
function gradeQuiz(){
  let score=0, answered=0;
  activeQuiz.forEach((q,i)=>{const chosen=document.querySelector(`input[name="q${i}"]:checked`);if(chosen){answered++;if(Number(chosen.value)===Number(q.answer))score++;}});
  if(answered<activeQuiz.length)return toast("Answer every question before submitting.");
  quizAttempts++;save(STORAGE.quizzes,quizAttempts);updateDashboard();
  const result=document.createElement("div");result.className="quiz-result";result.textContent=`Your score: ${score} / ${activeQuiz.length}`;
  const old=document.querySelector(".quiz-result");if(old)old.remove();$("quizArea").append(result);
  toast("Quiz submitted. Well done for practising!");
}

function renderTasks(){
  const list=$("taskList");
  if(!tasks.length){list.className="item-list empty-state";list.textContent="No tasks yet. Add one small goal to begin.";}
  else{list.className="item-list";list.innerHTML="";tasks.forEach((task,i)=>{
    const row=document.createElement("div");row.className="task-item"+(task.done?" done":"");
    const check=document.createElement("input");check.type="checkbox";check.checked=task.done;check.setAttribute("aria-label","Mark task complete");
    check.addEventListener("change",()=>{tasks[i].done=check.checked;save(STORAGE.tasks,tasks);renderTasks();});
    const copy=document.createElement("div");copy.className="item-copy";const title=document.createElement("strong");title.textContent=task.text;const due=document.createElement("small");due.textContent=task.date?`Due ${task.date}`:"No due date";copy.append(title,due);
    const del=document.createElement("button");del.className="delete-btn";del.textContent="×";del.setAttribute("aria-label","Delete task");del.addEventListener("click",()=>{tasks.splice(i,1);save(STORAGE.tasks,tasks);renderTasks();});
    row.append(check,copy,del);list.append(row);
  });}
  updateDashboard();
}
$("plannerForm").addEventListener("submit",e=>{e.preventDefault();tasks.push({text:$("taskInput").value.trim(),date:$("taskDate").value,done:false});save(STORAGE.tasks,tasks);e.target.reset();renderTasks();toast("Study task added.");});
$("clearTasks").addEventListener("click",()=>{tasks=tasks.filter(t=>!t.done);save(STORAGE.tasks,tasks);renderTasks();toast("Completed tasks cleared.");});

$("saveName").addEventListener("click",()=>{const name=$("studentName").value.trim();if(!name)return toast("Enter a display name.");localStorage.setItem(STORAGE.name,name);$("settingsMessage").textContent=`Display name saved as ${name}.`;toast("Profile name saved.");});
$("studentName").value=localStorage.getItem(STORAGE.name)||"";
renderSyllabus();renderTasks();updateDashboard();
// LEARNMATE AI - STUDENT PROFILE

const PROFILE_API = "http://localhost:5000/profile";

const saveNameButton = document.getElementById("saveName");

saveNameButton.addEventListener("click", async function () {

    const name = document.getElementById("studentName").value.trim();

    const message = document.getElementById("settingsMessage");

    if (!name) {
        message.textContent = "Please enter your name.";
        return;
    }

    try {

        message.textContent = "Saving your profile...";

        const response = await fetch(PROFILE_API, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                name: name,
                language: "English"
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to save profile");
        }

        message.textContent =
            "Profile saved successfully! Welcome, " + data.profile.name;

        // Update sidebar profile name
        const sidebarName = document.querySelector(".profile strong");

        if (sidebarName) {
            sidebarName.textContent = data.profile.name;
        }

        // Update sidebar avatar
        const avatar = document.querySelector(".profile .avatar");

        if (avatar) {
            avatar.textContent = data.profile.name.charAt(0).toUpperCase();
        }

    } catch (error) {

        console.error(error);

        message.textContent =
            "Could not connect to backend. Please check your server.";

    }

});
// =================================
// LEARNMATE AI DOUBT ASSISTANT
// =================================

const askButton = document.getElementById("askButton");

if (askButton) {
    askButton.addEventListener("click", async function () {

        const subject = document.getElementById("askSubject").value.trim();
        const question = document.getElementById("askQuestion").value.trim();
        const responseBox = document.getElementById("askResponse");

        if (!question) {
            responseBox.textContent = "Please enter your question first.";
            return;
        }

        askButton.disabled = true;
        askButton.textContent = "Thinking...";

        responseBox.textContent = "LearnMate AI is preparing your answer...";

        try {
            const response = await fetch("http://localhost:5000/ask-ai", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    question: "Subject: " + (subject || "General") +
                              "\nStudent question: " + question
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Something went wrong.");
            }

            responseBox.textContent = data.answer;

        } catch (error) {
            console.error("AI Error:", error);
            responseBox.textContent =
                "Sorry! Unable to connect to LearnMate AI. Please try again.";
        }

        askButton.disabled = false;
        askButton.innerHTML = 'Ask LearnMate <span>→</span>';
    });
}
// LEARNMATE AI PRACTICE QUIZ

const quizGenerate = document.getElementById("quizGenerate");

if (quizGenerate) {
    quizGenerate.addEventListener("click", async function () {

        const subject = document.getElementById("quizSubject").value.trim();
        const topic = document.getElementById("quizTopic").value.trim();
        const quizArea = document.getElementById("quizArea");

        if (!subject || !topic) {
            quizArea.textContent = "Please enter both subject and topic.";
            return;
        }

        quizGenerate.disabled = true;
        quizGenerate.textContent = "Generating quiz...";

        quizArea.textContent = "LearnMate AI is preparing your questions...";

        try {
            const response = await fetch("http://localhost:5000/ask-ai", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    question: `Create exactly 5 multiple-choice questions for a student.

Subject: ${subject}
Topic: ${topic}

Return ONLY a valid JSON array. Do not include markdown or extra text.

Each question must follow this format:
[
  {
    "question": "Question text",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctAnswer": 0,
    "explanation": "Short explanation"
  }
]

correctAnswer must be the zero-based index of the correct option (0, 1, 2, or 3).`
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Quiz generation failed.");
            }

            let quizData = data.answer.trim();

            quizData = quizData.replace(/```json/gi, "").replace(/```/g, "").trim();

            const questions = JSON.parse(quizData);

            if (!Array.isArray(questions) || questions.length !== 5) {
                throw new Error("Invalid quiz format.");
            }

            questions.forEach(q => {
                if (
                    typeof q.question !== "string" ||
                    !Array.isArray(q.options) ||
                    q.options.length !== 4 ||
                    !Number.isInteger(q.correctAnswer) ||
                    q.correctAnswer < 0 ||
                    q.correctAnswer > 3
                ) {
                    throw new Error("Invalid question format.");
                }
            });

            showQuiz(questions);

        } catch (error) {
            console.error("Quiz error:", error);
            quizArea.textContent =
                "Unable to generate the quiz. Please try again.";
        }

        quizGenerate.disabled = false;
        quizGenerate.innerHTML = 'Create 5-question quiz <span>→</span>';
    });
}

function showQuiz(questions) {

    const quizArea = document.getElementById("quizArea");

    quizArea.innerHTML = "";

    const form = document.createElement("form");

    questions.forEach((q, index) => {

        const questionCard = document.createElement("div");
        questionCard.className = "quiz-question";

        const heading = document.createElement("h3");
        heading.textContent = `${index + 1}. ${q.question}`;

        questionCard.appendChild(heading);

        q.options.forEach((option, optionIndex) => {

            const label = document.createElement("label");
            label.className = "quiz-option";

            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = `question${index}`;
            radio.value = optionIndex;
            radio.required = true;

            label.appendChild(radio);
            label.appendChild(document.createTextNode(" " + option));

            questionCard.appendChild(label);
        });

        form.appendChild(questionCard);
    });

    const submitButton = document.createElement("button");
    submitButton.type = "submit";
    submitButton.className = "primary-btn";
    submitButton.textContent = "Submit Quiz";

    form.appendChild(submitButton);

    const result = document.createElement("div");
    result.id = "quizResult";

    form.addEventListener("submit", function (event) {

        event.preventDefault();

        let score = 0;

        result.innerHTML = "";

        questions.forEach((q, index) => {

            const selected = form.querySelector(
                `input[name="question${index}"]:checked`
            );

            const selectedAnswer = Number(selected.value);

            const feedback = document.createElement("p");

            if (selectedAnswer === q.correctAnswer) {
                score++;
                feedback.textContent = `Question ${index + 1}: Correct!`;
            } else {
                feedback.textContent =
                    `Question ${index + 1}: Incorrect. Correct answer: ${q.options[q.correctAnswer]}`;
            }

            const explanation = document.createElement("p");
            explanation.textContent = "Explanation: " + q.explanation;

            result.appendChild(feedback);
            result.appendChild(explanation);
        });

        const scoreHeading = document.createElement("h2");
        scoreHeading.textContent = `Your Score: ${score}/5`;

        result.prepend(scoreHeading);

        submitButton.disabled = true;

        form.querySelectorAll("input").forEach(input => {
            input.disabled = true;
        });
    });

    quizArea.appendChild(form);
    quizArea.appendChild(result);
}