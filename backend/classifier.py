from config import DEPARTMENT_MAP


def detect_complaint_intent(text: str) -> bool:
  lowered = text.lower().strip()
  keywords = [
    "complaint",
    "complain",
    "report issue",
    "report",
    "repot",
    "book complaint",
    "file report",
    "file a repot",
    "file repot",
    "file a report",
    "raise issue",
    "civic problem",
    "problem on road",
    "civic issue",
    "pothole",
    "pit hole",
    "pithole",
    "garbage",
    "drainage",
    "streetlight",
    "water leak",
    "traffic",
    "traffic congestion",
  ]
  return any(keyword in lowered for keyword in keywords)


def classify_issue(text: str) -> tuple[str, str]:
  lowered = text.lower()
  if "pothole" in lowered or "pit hole" in lowered or "pithole" in lowered or "road" in lowered:
    return "pothole", DEPARTMENT_MAP["pothole"]
  if "garbage" in lowered or "waste" in lowered or "trash" in lowered:
    return "garbage", DEPARTMENT_MAP["garbage"]
  if "drain" in lowered or "sewage" in lowered or "flood" in lowered:
    return "drainage", DEPARTMENT_MAP["drainage"]
  if "streetlight" in lowered or "light" in lowered or "lamp" in lowered:
    return "streetlight", DEPARTMENT_MAP["streetlight"]
  if "water" in lowered or "pipe" in lowered or "leak" in lowered:
    return "water", DEPARTMENT_MAP["water"]
  if "traffic" in lowered or "congestion" in lowered or "jam" in lowered:
    return "traffic", DEPARTMENT_MAP["traffic"]
  if "tree" in lowered or "park" in lowered:
    return "tree", DEPARTMENT_MAP["tree"]
  return "other", "General Municipal Services"
