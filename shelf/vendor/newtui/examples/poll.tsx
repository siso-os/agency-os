// Modified by Agency OS for the shelf (local imports, theme or example data). See ../licences/.
"use client";
import { Poll, PollAnswer, PollAnswers, PollFooter, PollQuestion } from "../ui/poll";

export function PollExample() {
  return <Poll total={42} defaultValue={["friday"]} className="max-w-md"><PollQuestion>Which day suits the team dinner?</PollQuestion><PollAnswers><PollAnswer value="thursday" votes={11}>Thursday</PollAnswer><PollAnswer value="friday" votes={24}>Friday</PollAnswer><PollAnswer value="sunday" votes={7}>Sunday</PollAnswer></PollAnswers><PollFooter /></Poll>;
}
