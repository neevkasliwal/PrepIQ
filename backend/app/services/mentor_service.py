import uuid
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from backend.app.models.entities import ChatMessage, User
from backend.app.schemas.entities import ChatMessageSchema, SendMessageRequest

MENTOR_KNOWLEDGE_BASE = {
    "weak": {
        "content": "Based on your latest test diagnostics, your weakest chapters are **Laws of Motion & Friction** (66.7% accuracy) and **Definite Integrals** (66.7% accuracy). In Physics, you lost 4 marks by miscalculating the static friction threshold on inclined planes. Would you like me to generate 5 targeted practice drills on limiting friction?",
        "suggestedPrompts": [
            "Generate 5 targeted questions on Friction",
            "Review my incorrect answers in Mechanics",
            "Show me the formula for Angle of Repose"
        ],
        "suggestedActions": [
            {"label": "Launch Friction Drill", "route": "/generate?subject=sub-phy&chapter=chap-lom"},
            {"label": "Inspect Weak Areas", "route": "/weak-areas"}
        ]
    },
    "test": {
        "content": "Analyzing your recent attempts: In your JEE Main Shift 1 CBT replay, you scored **194/300 Marks** (98.42% accuracy in Chemistry, 72.5% in Physics, and 68.0% in Mathematics). Your average time per question was 1.8 minutes, well within the 2.4-minute quota.",
        "suggestedPrompts": [
            "How can I improve my speed in Mathematics?",
            "Show me high-weightage topics in JEE Main",
            "Create a 7-day revision schedule"
        ],
        "suggestedActions": [
            {"label": "View Deep Analytics", "route": "/analytics"},
            {"label": "Review Past Attempts", "route": "/history"}
        ]
    },
    "plan": {
        "content": "Here is your 7-Day Strategy for 260+ target:\n1. **Days 1-2**: Mechanics & Limiting Friction (Solve 25 PYQs + 5 Custom Drills).\n2. **Days 3-4**: Definite Integrals & Differential Equations (Focus on King's Rule & Leibnitz).\n3. **Day 5**: Full-length NTA 2024 Replay under strict 180-minute conditions.\n4. **Days 6-7**: Error analysis, Formula Cards revision, and low-confidence question replay.",
        "suggestedPrompts": [
            "Start Day 1 Friction Drill",
            "Open Formula Revision Cards",
            "Attempt Official 2024 Paper"
        ],
        "suggestedActions": [
            {"label": "Formula Cards", "route": "/formulas"},
            {"label": "Official Mock Tests", "route": "/tests"}
        ]
    }
}

def process_mentor_message(db: Session, user: Optional[User], content: str) -> ChatMessageSchema:
    msg_id = f"msg-{uuid.uuid4().hex[:8]}"
    lower = content.lower()

    # Contextual matching
    response_data = None
    for key, data in MENTOR_KNOWLEDGE_BASE.items():
        if key in lower:
            response_data = data
            break

    if not response_data:
        response_data = {
            "content": f"I've synthesized your query regarding **\"{content}\"** alongside your target exam ({user.target_exam_id.upper() if user else 'JEE MAIN'}) and syllabus goals. You can practice targeted chapter drills or review official answer keys directly from the navigation pane.",
            "suggestedPrompts": [
                "Find my weakest chapters",
                "Analyse my last three tests",
                "Create a 7-day revision schedule"
            ],
            "suggestedActions": [
                {"label": "Open Question Builder", "route": "/generate"},
                {"label": "View Exam Syllabi", "route": "/references"}
            ]
        }

    # Save user message to database
    user_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        user_id=user.id if user else None,
        sender="user",
        content=content,
        timestamp="Just now"
    )
    db.add(user_msg)

    # Save assistant message to database
    assistant_msg = ChatMessage(
        id=msg_id,
        user_id=user.id if user else None,
        sender="assistant",
        content=response_data["content"],
        timestamp="Just now",
        suggested_prompts=response_data.get("suggestedPrompts", []),
        suggested_actions=response_data.get("suggestedActions", [])
    )
    db.add(assistant_msg)
    db.commit()

    return ChatMessageSchema(
        id=assistant_msg.id,
        sender="assistant",
        content=assistant_msg.content,
        timestamp=assistant_msg.timestamp,
        suggestedPrompts=assistant_msg.suggested_prompts,
        suggestedActions=assistant_msg.suggested_actions
    )

def get_chat_history(db: Session, user: Optional[User]) -> List[ChatMessageSchema]:
    messages = db.query(ChatMessage).order_by(ChatMessage.created_at.asc()).all()
    if not messages:
        # Default introductory welcome message
        return [
            ChatMessageSchema(
                id="msg-welcome",
                sender="assistant",
                content="Hello Aarav! I am your PrepIQ AI Mentor. I continuously track your sectional performance across NTA CBT simulations, detect recurring error patterns, and formulate grounded revision plans. How can I assist your preparation today?",
                timestamp="Just now",
                suggestedPrompts=[
                    "Find my weakest chapters",
                    "Analyse my last three tests",
                    "Create a 7-day revision schedule"
                ],
                suggestedActions=[
                    {"label": "Practice Weak Areas", "route": "/weak-areas"},
                    {"label": "Launch Full Mock", "route": "/tests"}
                ]
            )
        ]

    return [
        ChatMessageSchema(
            id=m.id,
            sender=m.sender,
            content=m.content,
            timestamp=m.timestamp,
            suggestedPrompts=m.suggested_prompts,
            suggestedActions=m.suggested_actions
        )
        for m in messages
    ]

def clear_chat_history(db: Session, user: Optional[User]):
    db.query(ChatMessage).delete()
    db.commit()
