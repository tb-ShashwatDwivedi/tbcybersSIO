import React from "react";
import { API_NOTICE_TEXT_CLASS } from "../utils/apiNotice";

export default function FormApiNotice({ message, className = "" }) {
  if (!message) return null;
  return (
    <p className={[API_NOTICE_TEXT_CLASS, className].filter(Boolean).join(" ")}>{message}</p>
  );
}