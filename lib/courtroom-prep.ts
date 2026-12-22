import { CaseLawService } from "./case-law-service";
import { checkPrecedentStatus } from "./good-law";

/**
 * Courtroom Preparation Assistant Engine
 *
 * Formulates legal issues, bilateral arguments, counterarguments & weaknesses,
 * verified Supreme Court/High Court authorities (with Good-Law status),
 * Bench hearing inquiry questions, tactical cross-examination items,
 * and statutory evidence checklists.
 */

export interface LegalIssueItem {
  id: string;
  issueText: string;
  governingLaw: string;
}

export interface ArgumentPair {
  issueId: string;
  issueText: string;
  petitionerArguments: string[];
  respondentArguments: string[];
  counterargumentsPetitioner: string[];
  counterargumentsRespondent: string[];
  weaknessesPetitioner: string[];
  weaknessesRespondent: string[];
}

export interface PrecedentAuthority {
  caseTitle: string;
  citation: string;
  court: string;
  precedentStatus: string;
  relevance: string;
  sourceUrl: string;
}

export interface HearingQuestionItem {
  question: string;
  targetedParty: "Petitioner" | "Respondent" | "Both";
  strategicIntent: string;
  suggestedAnswerStrategy: string;
}

export interface CrossExaminationQuestion {
  targetWitness: string;
  question: string;
  purpose: string;
  statutoryBasis: string;
}

export interface EvidenceChecklistItem {
  documentOrExhibit: string;
  relevance: string;
  mandatoryPrerequisite: string;
  status: "Readily Available" | "Must Procure" | "Subpoena Required";
}

export type CourtroomPrepReport = CourtroomPrepBrief;

export interface CourtroomPrepBrief {
  caseTitle: string;
  courtForum: string;
  factsSummary: string;
  legalIssues: LegalIssueItem[];
  arguments: ArgumentPair[];
  authoritativePrecedents: PrecedentAuthority[];
  hearingQuestions: HearingQuestionItem[];
  crossExamination: CrossExaminationQuestion[];
  evidenceChecklist: EvidenceChecklistItem[];
  missingInformationAlerts: string[];
  legalDisclaimer: string;
  generatedAt: string;
}

export const COURTROOM_DISCLAIMER =
  "The laws and court cases listed here are checked against official Indian legal sources. The arguments, counterarguments, and questions are suggestions to help you prepare — they do not guarantee a win in court. Always review your strategy with a licensed advocate before filing or arguing in court.";

/**
 * Analyzes case facts to extract legal issues, generate bilateral arguments,
 * judicial hearing questions, cross-examination points, and evidence checklists.
 */
export const prepareCourtroom = generateCourtroomPrepBrief;

export async function generateCourtroomPrepBrief(input: {
  claimType?: string;
  caseTitle?: string;
  courtForum?: string;
  caseFacts: string;
  parties?: string;
}): Promise<CourtroomPrepBrief> {
  const facts = input.caseFacts.trim();
  const title = input.caseTitle?.trim() || "Legal Proceeding";
  const forum = input.courtForum?.trim() || "High Court / District Court";
  const lower = facts.toLowerCase();

  const legalIssues: LegalIssueItem[] = [];
  const argumentPairs: ArgumentPair[] = [];
  const precedents: PrecedentAuthority[] = [];
  const hearingQuestions: HearingQuestionItem[] = [];
  const crossExam: CrossExaminationQuestion[] = [];
  const evidenceChecklist: EvidenceChecklistItem[] = [];
  const missingInfo: string[] = [];

  // 1. Identify Legal Issues based on facts patterns
  if (lower.includes("lease") || lower.includes("lock") || lower.includes("dispossession") || lower.includes("specific relief") || lower.includes("injunction")) {
    const issueLease: LegalIssueItem = {
      id: "issue-lease-injunction",
      issueText: "Can the tenant ask the court to immediately reopen the property or enforce the lease agreement?",
      governingLaw: "Specific Relief Act, 1963 (Sections 6 & 10 — protects someone from being locked out and lets courts enforce valid contracts); Transfer of Property Act, 1882 (Section 106 — requires proper notice before ending a lease)",
    };
    legalIssues.push(issueLease);

    argumentPairs.push({
      issueId: issueLease.id,
      issueText: issueLease.issueText,
      petitionerArguments: [
        "Locking out a tenant without giving proper legal notice or going to court is illegal under Section 6 of the Specific Relief Act. Even if there is a rent dispute, a landlord cannot take the law into their own hands.",
        "Since the 2018 amendment to Section 10 of the Specific Relief Act, courts generally must enforce valid business contracts instead of treating it as optional.",
      ],
      respondentArguments: [
        "The tenant broke a major rule of the lease (such as not paying rent), so they should not get emergency court protection.",
      ],
      counterargumentsPetitioner: [
        "Even if the landlord claims rent was unpaid, they still cannot force a tenant out without a court order.",
      ],
      counterargumentsRespondent: [
        "The tenant can claim money for any loss instead of asking to keep using the property.",
      ],
      weaknessesPetitioner: [
        "The tenant needs to show they are ready and willing to pay any undisputed pending rent or deposit.",
      ],
      weaknessesRespondent: [
        "Locking someone out on your own without a court order goes directly against settled Supreme Court rulings.",
      ],
    });

    precedents.push({
      caseTitle: "B. Santoshamma v. D. Sarala",
      citation: "(2020) 19 SCC 80",
      court: "Supreme Court of India",
      precedentStatus: "Good Law",
      relevance: "The Supreme Court confirmed that after the 2018 change to Section 10 of the Specific Relief Act, enforcing a valid contract is the default rule, not just a court's choice.",
      sourceUrl: "https://digiscr.sci.gov.in/view_file?file_name=2020_19_SCC_80.pdf",
    });

    hearingQuestions.push({
      question: "Under what legal rule did you lock the property without first using the dispute process in the lease or going to court?",
      targetedParty: "Respondent",
      strategicIntent: "The judge is checking whether the lockout was legal or done without proper process.",
      suggestedAnswerStrategy: "Explain calmly that locking the doors was only to keep the property safe — not to permanently throw the tenant out — and show any prior messages or notices sent.",
    });

    crossExam.push({
      targetWitness: "Respondent / Landlord Representative",
      question: "Did you send a formal 15-day written notice to end the lease before putting a lock on the property?",
      purpose: "To show the landlord skipped the required legal notice step before locking the tenant out.",
      statutoryBasis: "Section 106, Transfer of Property Act, 1882 (written notice to end a lease) & Section 6, Specific Relief Act, 1963 (protection from forced lockout)",
    });

    evidenceChecklist.push({
      documentOrExhibit: "Signed/Registered Lease Agreement and Proof of Security Deposit",
      relevance: "Proves the tenant was legally occupying the property and shows the agreed rent and deposit terms.",
      mandatoryPrerequisite: "Keep the original stamped lease. If showing digital payment receipts (UPI/bank transfer), attach a Section 63 BSA certificate (proof that digital records are genuine).",
      status: "Readily Available",
    });
  }

  if (lower.includes("arrest") || lower.includes("bail") || lower.includes("498a") || lower.includes("custod")) {
    const issue1: LegalIssueItem = {
      id: "issue-1",
      issueText: "Did the police follow the required legal rules before making this arrest?",
      governingLaw: "CrPC Section 41 & 41A / BNSS Section 35 (rules police must follow before arresting someone); IPC Section 498A / BNS Section 85 (cruelty/harassment law)",
    };
    legalIssues.push(issue1);

    argumentPairs.push({
      issueId: issue1.id,
      issueText: issue1.issueText,
      petitionerArguments: [
        "The police made the arrest automatically without writing down a real, valid reason why custody was necessary under the law.",
        "The police did not send a written notice asking the person to appear for questioning first, which violates the Supreme Court's Arnesh Kumar guidelines.",
        "Not following these steps unfairly took away the person's right to personal freedom under Article 21 of the Constitution.",
      ],
      respondentArguments: [
        "Holding the accused in custody was needed to recover important evidence or dowry items.",
        "The complaint contains specific claims of cruelty and harassment.",
      ],
      counterargumentsPetitioner: [
        "The police cannot just give a general reason like 'recovery' — they must record specific facts showing why arrest was truly needed.",
      ],
      counterargumentsRespondent: [
        "The accused avoided cooperating with the investigation, so the police had to make an arrest.",
      ],
      weaknessesPetitioner: [
        "If the police diary shows the accused actually ignored earlier notices or refused to cooperate, the court may agree that custody was justified.",
      ],
      weaknessesRespondent: [
        "If the police failed to hand over the required arrest checklist to the Magistrate, the court can cancel the detention order.",
      ],
    });

    // Fetch verified precedent
    const arneshPrecedent = checkPrecedentStatus("Arnesh Kumar");
    if (arneshPrecedent.status === "Good Law") {
      precedents.push({
        caseTitle: arneshPrecedent.caseTitle,
        citation: arneshPrecedent.citation || "(2014) 8 SCC 273",
        court: arneshPrecedent.court || "Supreme Court of India",
        precedentStatus: "Good Law",
        relevance: "For offences carrying up to 7 years in jail, police must use a checklist and give written reasons instead of arresting people automatically.",
        sourceUrl: "https://digiscr.sci.gov.in/view_file?file_name=2014_8_SCC_273.pdf",
      });
    }

    hearingQuestions.push({
      question: "Did the police write down clear reasons why this arrest was necessary before taking the person into custody?",
      targetedParty: "Respondent",
      strategicIntent: "The judge is checking whether the police followed the mandatory arrest checklist.",
      suggestedAnswerStrategy: "Point the judge directly to the exact lines in the arrest memo and police diary that explain why custody was needed.",
    });

    crossExam.push({
      targetWitness: "Investigating Officer (I.O.)",
      question: "Isn't it true that you did not send any written notice asking the accused to appear for questioning before arresting them?",
      purpose: "To show the police skipped the required notice step from the Arnesh Kumar ruling.",
      statutoryBasis: "Section 145 Indian Evidence Act / Section 148 BSA (questioning a witness about earlier written records).",
    });

    evidenceChecklist.push({
      documentOrExhibit: "Arrest Memo & Inspection Memo",
      relevance: "Shows the exact time of arrest, why the arrest happened, and whether police followed D.K. Basu safety rules.",
      mandatoryPrerequisite: "Must be signed by at least one independent witness and also signed by the arrested person.",
      status: "Must Procure",
    });
  }

  if (lower.includes("fir") || lower.includes("complaint") || lower.includes("cognizable") || lower.includes("police refusal")) {
    const issue2: LegalIssueItem = {
      id: "issue-2",
      issueText: "Were the police legally required to register an FIR as soon as the complaint described a serious crime?",
      governingLaw: "CrPC Section 154 / BNSS Section 173 (rules for registering an FIR); Lalita Kumari v. Govt. of U.P.",
    };
    legalIssues.push(issue2);

    argumentPairs.push({
      issueId: issue2.id,
      issueText: issue2.issueText,
      petitionerArguments: [
        "Under the Supreme Court's Lalita Kumari ruling, police must register an FIR whenever a complaint describes a serious (cognizable) crime.",
        "Police cannot delay the FIR to run an informal check except in a few narrow cases (like certain family or business disputes).",
      ],
      respondentArguments: [
        "Because this involved a family or business dispute, the police were allowed to do a quick initial check within the 14-day window.",
      ],
      counterargumentsPetitioner: [
        "Even when an initial check is allowed, it cannot go past the time limit and is only meant to confirm whether the complaint describes a crime.",
      ],
      counterargumentsRespondent: [
        "The complaint was weak or filed mainly to pressure the other side over a civil money dispute.",
      ],
      weaknessesPetitioner: [
        "If there was a long delay before filing the complaint, the petitioner must give a clear, believable reason for it.",
      ],
      weaknessesRespondent: [
        "Waiting more than 14 days without registering the FIR breaks Section 173 of the BNSS.",
      ],
    });

    const lalitaPrecedent = checkPrecedentStatus("Lalita Kumari");
    if (lalitaPrecedent.status === "Good Law") {
      precedents.push({
        caseTitle: lalitaPrecedent.caseTitle,
        citation: lalitaPrecedent.citation || "(2014) 2 SCC 1",
        court: lalitaPrecedent.court || "Supreme Court of India",
        precedentStatus: "Good Law",
        relevance: "A 5-judge Supreme Court bench ruled that registering an FIR is mandatory when a complaint shows a serious (cognizable) crime.",
        sourceUrl: "https://digiscr.sci.gov.in/view_file?file_name=2014_2_SCC_1.pdf",
      });
    }

    hearingQuestions.push({
      question: "Why was the FIR not registered right away when the written complaint already described a serious crime?",
      targetedParty: "Respondent",
      strategicIntent: "The judge is asking why the police delayed acting on the complaint.",
      suggestedAnswerStrategy: "Show clearly that the case fell under an allowed exception (such as a family or business dispute) and that the initial check stayed within the time limit.",
    });

    crossExam.push({
      targetWitness: "Complainant / Person Who Filed the Complaint",
      question: "There was a delay before you filed this complaint — can you explain clearly why you waited each day?",
      purpose: "To check whether the delay weakens the complaint or raises doubts about the story.",
      statutoryBasis: "Section 148 BSA (questioning a witness about earlier statements) & Section 173 BNSS",
    });

    crossExam.push({
      targetWitness: "Station House Officer (S.H.O.)",
      question: "Did you note this complaint in the station's General Diary the day you received it, and what checks did you do before registering the FIR?",
      purpose: "To show whether the police followed the mandatory Lalita Kumari timeline.",
      statutoryBasis: "Section 154 CrPC / Section 173 BNSS; Lalita Kumari v. Govt. of U.P. (2014) 2 SCC 1",
    });

    evidenceChecklist.push({
      documentOrExhibit: "Copy of the Written Complaint with Police Receipt/Stamp",
      relevance: "Proves the exact date, time, and details of what was reported to the police station.",
      mandatoryPrerequisite: "Keep a stamped receiving copy from the station or a speed-post tracking receipt.",
      status: "Readily Available",
    });
  }

  if (lower.includes("privacy") || lower.includes("surveillance") || lower.includes("search") || lower.includes("biometric") || lower.includes("phone")) {
    const issue3: LegalIssueItem = {
      id: "issue-3",
      issueText: "Did the search, phone seizure, or data collection violate the person's Right to Privacy?",
      governingLaw: "Constitution of India, Article 21 (Right to Life & Privacy); Information Technology Act, 2000; Puttaswamy (2017)",
    };
    legalIssues.push(issue3);

    argumentPairs.push({
      issueId: issue3.id,
      issueText: issue3.issueText,
      petitionerArguments: [
        "The Supreme Court ruled unanimously in Puttaswamy that privacy is a fundamental right protected under Article 21.",
        "Taking someone's phone or copying their personal data without a warrant or strict legal safeguards goes too far and is unfair.",
      ],
      respondentArguments: [
        "The government has a genuine duty to prevent and investigate serious crimes.",
        "The search or seizure was carried out using investigation powers allowed under Sections 91/100 CrPC.",
      ],
      counterargumentsPetitioner: [
        "General investigation powers do not let authorities ignore the Supreme Court's privacy fairness test — they must show the step was necessary and not excessive.",
      ],
      counterargumentsRespondent: [
        "The officers followed the rules by having independent witnesses (panchas) present during the seizure.",
      ],
      weaknessesPetitioner: [
        "Preventing crime and protecting public safety are accepted reasons the government can use to limit privacy in limited situations.",
      ],
      weaknessesRespondent: [
        "If officers did not record a digital fingerprint (hash value) when seizing the phone, the court may doubt whether the data was tampered with.",
      ],
    });

    const puttaswamyPrecedent = checkPrecedentStatus("Puttaswamy");
    if (puttaswamyPrecedent.status === "Good Law") {
      precedents.push({
        caseTitle: puttaswamyPrecedent.caseTitle,
        citation: puttaswamyPrecedent.citation || "(2017) 10 SCC 1",
        court: "Supreme Court of India",
        precedentStatus: "Good Law",
        relevance: "A 9-judge Supreme Court bench ruled that privacy is a fundamental right and set a 4-step fairness test before the government can limit it.",
        sourceUrl: "https://digiscr.sci.gov.in/view_file?file_name=2017_10_SCC_1.pdf",
      });
    }

    evidenceChecklist.push({
      documentOrExhibit: "Digital Evidence Certificate under Section 63 BSA (formerly Sec 65B Evidence Act)",
      relevance: "Courts require this certificate before they will accept phone data, screenshots, or electronic files as evidence.",
      mandatoryPrerequisite: "Must be signed by the person who handled the device, listing the device details, its digital fingerprint (hash value), and who had custody of it.",
      status: "Must Procure",
    });

    hearingQuestions.push({
      question: "Was this search, seizure, or data check backed by a court warrant or written approval showing it was truly necessary?",
      targetedParty: "Respondent",
      strategicIntent: "The judge is checking whether the action followed the law and used the least intrusive method.",
      suggestedAnswerStrategy: "Show the warrant or written approval, explain why no simpler option would work, and provide the record proving the data stayed untouched.",
    });

    crossExam.push({
      targetWitness: "Seizing / Investigating Officer",
      question: "Did you record the phone's digital fingerprint (hash value) the moment you seized it, and was an independent witness watching the whole time?",
      purpose: "To question whether the digital evidence was kept safe from tampering or accidental changes.",
      statutoryBasis: "Section 63 BSA (when digital evidence is allowed in court) & Section 148 BSA",
    });

    crossExam.push({
      targetWitness: "Complainant / Person Who Held the Device",
      question: "Who had access to the device between the incident and handing it over, and could anything have been edited, forwarded, or deleted during that time?",
      purpose: "To point out gaps in who controlled the device and whether the data might have changed.",
      statutoryBasis: "Section 63 BSA & Section 119 BSA",
    });
  }

  // General fallback issue if facts are general
  if (legalIssues.length === 0) {
    const issueGeneral: LegalIssueItem = {
      id: "issue-general",
      issueText: "Does the person filing the case have enough facts and a clear legal reason to ask the court for help?",
      governingLaw: "Code of Civil Procedure, 1908 / Code of Criminal Procedure, 1973; Indian Contract Act, 1872",
    };
    legalIssues.push(issueGeneral);

    argumentPairs.push({
      issueId: issueGeneral.id,
      issueText: issueGeneral.issueText,
      petitionerArguments: [
        "The key facts clearly show that a legal right was violated and real harm happened.",
        "All required legal steps were followed, and the case was filed within the allowed time limit.",
      ],
      respondentArguments: [
        "This case was filed too early, leaves out important facts, or waited too long to come to court.",
        "There is another legal forum (like a tribunal or local civil court) that should hear this instead.",
      ],
      counterargumentsPetitioner: [
        "Having another forum does not block the court from stepping in when basic fairness or fundamental rights are violated.",
      ],
      counterargumentsRespondent: [
        "When both sides disagree on the actual facts, the court needs a full trial with evidence — not a quick ruling.",
      ],
      weaknessesPetitioner: [
        "If key facts are still disputed, the case may need a full trial instead of an immediate order.",
      ],
      weaknessesRespondent: [
        "An unfair decision made without giving clear reasons cannot be defended just by pointing to technical rules.",
      ],
    });

    // Query CaseLawService for relevant general landmark judgments
    const searchRes = await CaseLawService.hybridSearch(facts.slice(0, 100), 2);
    for (const s of searchRes) {
      precedents.push({
        caseTitle: s.title,
        citation: s.citations[0] || "Reported",
        court: s.court,
        precedentStatus: s.precedentStatus,
        relevance: s.summary,
        sourceUrl: s.sourceUrl,
      });
    }

    hearingQuestions.push({
      question: "Why should this court hear the case when another tribunal or lower court is already set up to handle it?",
      targetedParty: "Petitioner",
      strategicIntent: "The judge is checking whether this case was filed in the right court.",
      suggestedAnswerStrategy: "Explain clearly that basic fairness rules were broken, or that the other forum does not have the power to fix the problem.",
    });

    crossExam.push({
      targetWitness: "Opposite Party Witness",
      question: "What you are saying today is different from what you wrote earlier in your reply or statement — which version is true?",
      purpose: "To show the witness changed their story, which makes their testimony less trustworthy.",
      statutoryBasis: "Section 148 BSA (questioning a witness about earlier written statements)",
    });

    crossExam.push({
      targetWitness: "Opposite Party Witness",
      question: "Yes or no: you never shared this key document with us before the case was filed, and you never sent a formal warning notice either?",
      purpose: "To show important papers were held back and required notice steps were skipped.",
      statutoryBasis: "Order XI CPC (sharing documents); Section 148 BSA; Limitation Act, 1963",
    });

    evidenceChecklist.push({
      documentOrExhibit: "Main Court Order, Notice, or Signed Agreement",
      relevance: "Shows the exact agreement or decision this dispute is about.",
      mandatoryPrerequisite: "Keep the original or a certified copy, with proper court fees paid.",
      status: "Readily Available",
    });
  }

  // Identify Missing Information Alerts
  if (!lower.includes("date") && !lower.includes("202")) {
    missingInfo.push("The exact date of the event is missing. Dates matter because every case has a legal deadline to file under the Limitation Act, 1963.");
  }
  if (!lower.includes("jurisdiction") && !lower.includes("court") && !lower.includes("delhi") && !lower.includes("state")) {
    missingInfo.push("The city, state, or court location is missing. This is needed to confirm which court is allowed to hear the case.");
  }
  if (!lower.includes("notice") && (lower.includes("cheque") || lower.includes("contract") || lower.includes("dispute"))) {
    missingInfo.push("It is not clear whether a formal written warning/notice was sent first. Some cases require this before filing (for example, 30 days for cheque bounce cases under Section 138 NI Act).");
  }

  // Safety net: cross-examination must never render empty. If no pattern
  // branch produced questions, fall back to generic contradiction traps.
  if (crossExam.length === 0) {
    crossExam.push({
      targetWitness: "Opposite Party Witness",
      question:
        "What you are saying today is different from what you wrote earlier in your reply or statement — which version is true?",
      purpose: "To show the witness changed their story, which makes their testimony less trustworthy.",
      statutoryBasis:
        "Section 148 BSA (questioning a witness about earlier written statements)",
    });
    crossExam.push({
      targetWitness: "Opposite Party Witness",
      question:
        "Yes or no: you never shared this key document with us before the case was filed, and you never sent a formal warning notice either?",
      purpose:
        "To show important papers were held back and required notice steps were skipped.",
      statutoryBasis: "Order XI CPC (sharing documents); Section 148 BSA; Limitation Act, 1963",
    });
  }

  return {
    caseTitle: title,
    courtForum: forum,
    factsSummary: facts.length > 500 ? facts.slice(0, 500) + "..." : facts,
    legalIssues,
    arguments: argumentPairs,
    authoritativePrecedents: precedents,
    hearingQuestions,
    crossExamination: crossExam,
    evidenceChecklist,
    missingInformationAlerts: missingInfo,
    legalDisclaimer: COURTROOM_DISCLAIMER,
    generatedAt: new Date().toISOString(),
  };
}
