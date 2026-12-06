// Field definitions shared by the forms, Master List, reports and importer.

export const EMPLOYMENT_STATUSES = ['REGULAR - PERMANENT', 'TEMPORARY', 'CASUAL', 'COTERMINOUS', 'ELECTIVE', 'JOB ORDER', 'CONTRACT OF SERVICE', 'HONORARIUM'];
// The former combined status; records still carrying it are treated as Contract of Service
export const LEGACY_JOCOS = 'JOB ORDER/CONTRACT OF SERVICE';
export const EMPLOYEE_STATUSES = ['Active', 'Resigned', 'Transferred Out', 'Retired', 'Separated by Death', 'Dismissed', 'End of Contract'];
export const SEXES = ['Male', 'Female'];
export const CIVIL_STATUSES = ['Single', 'Married', 'Widowed', 'Separated', 'Annulled', 'Solo Parent'];
export const HIGHEST_EDUC = ['Elementary Level', 'Elementary Graduate', 'High School Level', 'High School Graduate', 'Senior High School Graduate', 'Vocational/Technical Course', 'College Level (did not finish)'];
export const CSC_EDUC = ['Elementary Graduate', 'Junior High School Completer (K–12)', 'Senior High School Graduate (K–12)', 'High School Graduate (Old Curriculum)', 'Technical-Vocational / Associate Degree Graduate', 'College Graduate / Bachelor’s Degree', 'Post-baccalaureate Professional Degree (e.g., MD, JD, LL.B.)', 'Master’s Degree', 'Doctoral Degree (e.g., PhD, EdD)'];
export const JOCOSC6 = ['Yes - Substitute', 'Yes - Provisional', 'Yes - Temporary', 'Yes - Fixed-Term', 'Yes - First Level Career', 'Yes - Job Order (JO)', 'Yes - Contract of Service (COS)', 'Yes - Casual', 'Yes - Contractual', 'Yes - Coterminous', 'Yes - Category III Workers', 'Yes - Category IV Workers', 'No'];
export const CS_ELIG_USED = ['Yes - CSE-PPT Professional', 'Yes - CSE-PPT Sub-Professional', 'Yes - COMEX/CSDEX Professional', 'Yes - COMEX/CSDEX Sub-Professional', 'Yes - Fire Officer Examination (FOE)', 'Yes - Penology Officer Examination (POE)', 'Yes - Basic Competency on Local Treasury Examination (BCLTE)', 'Yes - Foreign Service Officer (FSO)', 'Yes - Meat Inspection and Safety Examination (MISE)', 'Yes - Sangguniang Kabataan Official Eligibility (SKOE)', 'Yes - Honor Graduate Eligibility (PD 907)', 'Yes - Barangay Official Eligibility (RA 7160)', 'Yes - Skills Eligibility (Category I and Category II)', 'Yes - CSE-PR (JOCOSC6, MUP, etc.)', 'Yes - OFW-PR', 'Yes - Sangguniang Member Eligibility (RA 10156)', 'Yes - EDP Specialist Eligibility (CSC Resolution 90-086)', 'Yes - Barangay Health Worker Eligibility (RA 7883)', 'Yes - Scientific and Technological Specialist Eligibility (PD 997)', 'Yes - Barangay Nutrition Scholar Eligibility (PD 1569)', 'Yes - Veteran Preference Rating (EO 132/790)', 'Yes - Foreign School Honor Graduate Eligibility', 'Others', 'No CSC Eligibility'];
export const NATURE_OF_WORK = ['Clerical services', 'Health and allied services', 'Janitorial services', 'Security services', 'Teaching services', 'Technical services', 'Trades and crafts/laborer', 'IT services', 'Others'];
export const CS_LEVELS = ['1st level', '2nd level', '3rd level', 'No eligibility'];
export const POS_LEVELS = ['K', 'A', 'S', 'T'];
export const POS_CLASS = ['1', '2', 'Executive/Managerial', '3', 'PA'];
export const APPT_STATUS = ['P', 'PROVISIONAL', 'T', 'S', 'CT', 'E', 'FT', 'PA'];
export const RATING_PERIODS = ['January-June', 'July-December'];
export const TRAINING_TYPES = ['Managerial', 'Supervisory', 'Technical', 'Foundation', 'Others'];

export const DEFAULT_OFFICES = [
  ['MMO', 'Office of the Municipal Mayor'], ['VMO', 'Office of the Municipal Vice Mayor'], ['SBO', 'Office of the Sangguniang Bayan'],
  ['MADO', 'Office of the Municipal Administrator'], ['MHRMO', 'Municipal Human Resource Management Office'],
  ['MPDO', 'Municipal Planning and Development Office'], ['MCRO', 'Office of the Municipal Civil Registrar'],
  ['GSO', 'Municipal General Services Office'], ['MBO', 'Office of the Municipal Budget Officer'],
  ['MACCO', 'Office of the Municipal Accountant'], ['MTO', 'Office of the Municipal Treasurer'],
  ['MASSO', 'Office of the Municipal Assessor'], ['MELMO', 'Office of the Municipal Event Logistics and Management'],
  ['MHO', 'Municipal Health Office'], ['MSWDO', 'Municipal Social Welfare and Development Office'],
  ['MAGRO', 'Office of the Municipal Agriculturist'], ['MEO / Motorpool', 'Office of the Municipal Engineer'],
  ['MEEDMO', 'Municipal Economic Enterprise Development and Management Office'],
  ['MDRRMO', 'Municipal Disaster Risk Reduction and Management Office'],
  ['MENRO', 'Municipal Environment and Natural Resources Office'],
  ['HOUSING, TOURISM, LIEPO', "Municipal Mayor's Office - HOUSING, TOURISM, LIEPO"],
  ['PESO', 'Public Employment Service Office'], ['Population and Nutrition Office', 'Municipal Population and Nutrition Office'],
  ['MIO', 'Municipal Information Office'], ['CSU', 'Civil Security Unit'],
  ['ABEFAP', 'Agri-Business Enterprise - Farmers Assistance Program'], ['ALS', 'Alternative Learning System'],
  ['COMELEC', 'Commission on Elections'], ['DILG', 'Department of the Interior and Local Government'],
  ['MMO-BFP', "Municipal Mayor's Office - Bureau of Fire Protection"],
].map(([code, name]) => ({ code, name }));

export const DEFAULT_SETTINGS = {
  agency: 'Local Government Unit of Asuncion, Davao del Norte',
  lguName: 'Municipality of Asuncion',
  province: 'Province of Davao del Norte',
  hrmoName: 'Municipal Human Resource Management Office',
  cscRO: 'CSC Regional Office XI',
  areaCode: '011',
  areaType: 'M',
  asOf: '',
  offices: DEFAULT_OFFICES,
  certSignatoryName: 'DR. JAMES C. ROYO, CHRA',
  certSignatoryPosition: 'Municipal Government Department Head I (HRMO V)',
  preparedBy: '', preparedByPosition: '',
  certifiedBy: 'DR. JAMES C. ROYO, CHRA', certifiedByPosition: 'Municipal Government Department Head I (HRMO V)',
  notedBy: 'HON. ATTY. ROSARIO R. DAYADAY', notedByPosition: 'Municipal Mayor',
  srSignatoryName: 'JAMES C. ROYO, PhD, CHRA', srSignatoryPosition: '',
  // HRMO Account Update Form (first sheet of the CSC plantilla template)
  cscFieldOffice: '', agencyEmail: '', headOfOffice: '', hrmoFocalLast: '', hrmoFocalFirst: '', hrmoFocalMiddle: '', hrmoFocalSex: '', hrmoFocalPosition: '', hrmoFocalStatus: '', hrmoContact: '', hrmoEmail: '',
};

// Employee fields: [key, label, group, type, options]
// type: text | date | select | number | textarea
export const EMPLOYEE_FIELDS = [
  ['name', 'Name of Employee (SURNAME, FIRST NAME M.I.)', 'main', 'text'],
  ['position', 'Position Title', 'main', 'text'],
  ['employmentStatus', 'Employment Status', 'main', 'select', EMPLOYMENT_STATUSES],
  ['sg', 'Salary Grade', 'main', 'text'],
  ['dailyRate', 'Daily Rate (if COS/JO)', 'main', 'text'],
  ['monthlyRate', 'Monthly Rate (if Honorarium)', 'main', 'text'],
  ['rata', 'RATA (monthly, for the certificate)', 'main', 'text'],
  ['mobileAllowance', 'Mobile Allowance (monthly)', 'main', 'text'],
  ['magnaCarta', 'Magna Carta Allowance (monthly)', 'main', 'text'],
  ['bachelor', "Bachelor's Degree", 'main', 'text'],
  ['master', "Master's Degree", 'main', 'text'],
  ['doctor', "Doctor's Degree", 'main', 'text'],
  ['highestEduc', 'Highest Educational Attainment (if no college degree)', 'main', 'select', HIGHEST_EDUC],
  ['birthdate', 'Birthdate', 'main', 'date'],
  ['sex', 'Sex', 'main', 'select', SEXES],
  ['doe', 'Date of Employment', 'main', 'date'],
  ['doePerm', 'Date of Original Appointment', 'main', 'date'],
  ['tempApptDate', 'Date of Temporary Appointment (if Temporary)', 'main', 'date'],
  ['eligibility', 'Eligibility (type NONE if none)', 'main', 'text'],
  ['office', 'Present Office Assignment', 'main', 'office'],
  ['station', 'Official Station', 'main', 'office'],
  ['designation', 'Designation/s', 'main', 'text'],
  ['status', 'Employee Status', 'main', 'select', EMPLOYEE_STATUSES],
  ['separationDate', 'Date of Separation', 'main', 'date'],
  ['remarks', 'Remarks', 'main', 'text'],

  ['cscLast', 'Last Name', 'csc', 'text'],
  ['cscFirst', 'First Name / Extension (Jr., Sr., III)', 'csc', 'text'],
  ['cscMiddle', 'Middle Name (full)', 'csc', 'text'],
  ['tin', 'TIN', 'csc', 'text'],
  ['gsis', 'GSIS BP Number', 'csc', 'text'],
  ['itemNo', 'Plantilla Item Number', 'csc', 'text'],
  ['step', 'Salary Step (1-8)', 'csc', 'text'],
  ['authSalary', 'Authorized Annual Salary', 'csc', 'text'],
  ['actualSalary', 'Actual Annual Salary', 'csc', 'text'],
  ['posLevel', 'Position Level (K/A/S/T)', 'csc', 'select', POS_LEVELS],
  ['posClass', 'Position Classification', 'csc', 'select', POS_CLASS],
  ['apptStatus', 'Appointment Status (CSC code)', 'csc', 'select', APPT_STATUS],
  ['lastPromotion', 'Date of Last Promotion/Appointment', 'csc', 'date'],
  ['csLevel', 'Level of CS Eligibility', 'csc', 'select', CS_LEVELS],
  ['csEligUsed', 'CS Eligibility Used for Latest Appointment', 'csc', 'select', CS_ELIG_USED],
  ['csEligOther', 'Other CS Eligibility (specify)', 'csc', 'text'],
  ['cscEducLevel', 'Highest Educational Level as of Original Appointment', 'csc', 'select', CSC_EDUC],
  ['jocosc6', 'Latest Previous Engagement (JOCOSC6)', 'csc', 'select', JOCOSC6],
  ['pwd', 'PWD (Y)', 'csc', 'select', ['Y']],
  ['ip', 'Indigenous People (Y)', 'csc', 'select', ['Y']],
  ['soloParent', 'Solo Parent ID No.', 'csc', 'text'],
  ['abolished', 'Position Abolished (Y)', 'csc', 'select', ['Y']],
  ['dissolved', 'Position Dissolved (Y)', 'csc', 'select', ['Y']],
  ['workStatus', 'Work Status for the IGHR (JO or COS)', 'csc', 'select', ['JO', 'COS']],
  ['natureOfWork', 'Nature of Work', 'csc', 'select', NATURE_OF_WORK],
  ['natureOfWorkSpecify', 'Nature of Work (specify)', 'csc', 'text'],
  ['yearsCasual', 'Years of Service as Casual/Contractual/JO/COS', 'csc', 'text'],
  ['yearFirstJo', 'Year First Engaged as JO/COS', 'csc', 'text'],

  ['philhealth', 'PhilHealth Number', 'personal', 'text'],
  ['pagibig', 'Pag-IBIG (HDMF) MID Number', 'personal', 'text'],
  ['sss', 'SSS Number', 'personal', 'text'],
  ['civilStatus', 'Civil Status', 'personal', 'select', CIVIL_STATUSES],
  ['address', 'Residential Address', 'personal', 'text'],
  ['contact', 'Contact Number', 'personal', 'text'],
  ['email', 'Email Address', 'personal', 'text'],
  ['emergencyName', 'Emergency Contact Person', 'personal', 'text'],
  ['emergencyContact', 'Emergency Contact Number', 'personal', 'text'],
  ['contractStart', 'Contract Start (JO/COS/Casual)', 'personal', 'date'],
  ['contractEnd', 'Contract End (JO/COS/Casual)', 'personal', 'date'],
  ['lastStepIncrement', 'Date of Last Step Increment', 'personal', 'date'],
  ['placeOfBirth', 'Place of Birth', 'personal', 'text'],
  ['maidenName', 'Maiden Name (if married)', 'personal', 'text'],
];

export const FIELD = Object.fromEntries(EMPLOYEE_FIELDS.map(([k, label, group, type, options]) => [k, { key: k, label, group, type, options }]));
export const DATE_FIELDS = EMPLOYEE_FIELDS.filter((f) => f[3] === 'date').map((f) => f[0]);
export const REQUIRED = ['name', 'position', 'employmentStatus', 'birthdate', 'sex', 'office'];
// Dates required by employment status: JO/COS and Honorarium need the Date of Employment; Permanent, Casual,
// Temporary, Coterminous and Elective need the
// Date of Original Appointment and the Date of Last Promotion/Appointment
export function requiredFor(status) {
  if (['JOB ORDER', 'CONTRACT OF SERVICE', 'JOB ORDER/CONTRACT OF SERVICE', 'HONORARIUM'].includes(status)) return [...REQUIRED, 'doe'];
  if (['REGULAR - PERMANENT', 'CASUAL', 'TEMPORARY', 'COTERMINOUS', 'ELECTIVE'].includes(status)) return [...REQUIRED, 'doePerm', 'lastPromotion'];
  return REQUIRED;
}

// Columns available in the Master List / Report Builder (computed ones included)
export const LIST_COLUMNS = [
  ['name', 'Name of Employee'], ['position', 'Position Title'], ['employmentStatus', 'Employment Status'], ['sg', 'Salary Grade'],
  ['dailyRate', 'Daily Rate'], ['monthlyRate', 'Monthly Rate (Honorarium)'], ['officeFull', 'Present Office Assignment'], ['stationFull', 'Official Station'], ['designation', 'Designation/s'],
  ['sex', 'Sex'], ['birthdate', 'Birthdate'], ['age', 'Age'], ['doe', 'Date of Employment'], ['doePerm', 'Date of Original Appointment'],
  ['yearsLgu', 'Years in the LGU'], ['yearsPerm', 'Years in the Government'], ['eligibility', 'Eligibility'], ['bachelor', "Bachelor's Degree"], ['master', "Master's Degree"],
  ['doctor', "Doctor's Degree"], ['highestEduc', 'Highest Educational Attainment'], ['status', 'Employee Status'],
  ['separationDate', 'Date of Separation'], ['remarks', 'Remarks'], ['itemNo', 'Plantilla Item No.'], ['step', 'Step'],
  ['actualSalary', 'Annual Salary'], ['tin', 'TIN'], ['gsis', 'GSIS BP No.'], ['contact', 'Contact Number'], ['contractEnd', 'Contract End'],
];
