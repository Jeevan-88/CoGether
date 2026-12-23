/**
 * CoStudy mega catalog: 455 real subjects across 24 career roads.
 *
 * Each career lists its subjects in curriculum order — foundations first,
 * then core/advanced topics, then projects, and finally interview/job
 * preparation. Subject records are expanded from those ordered title lists
 * so the ordering stays easy to review and edit.
 *
 * Economy rules: the first 3 subjects of every career road are free
 * (cost 0); every later subject costs between 40 and 90 coins; completing
 * any subject earns 100 coins.
 *
 * Icons are short text codes (initials), never emoji.
 */

const CAREER_DEFS = [
  {
    id: 'cse', label: 'CSE', sub: 'Computer Science & Software Engineering',
    color: '#2563eb', icon: 'CSE', demand: 'Very High',
    life: 'the apps and websites you open every day',
    life2: 'online payments, maps and messaging working without a hitch',
    titles: [
      'Computer Fundamentals',
      'Programming in C',
      'Python Programming for CSE',
      'Object-Oriented Programming with Java',
      'Data Structures',
      'Algorithms and Complexity Analysis',
      'Discrete Mathematics for Computing',
      'Database Management Systems',
      'SQL and Relational Database Design',
      'Operating Systems',
      'Computer Networks',
      'Theory of Computation',
      'Compiler Design',
      'Computer Architecture and Organization',
      'Software Engineering Principles',
      'Web Development with HTML and CSS',
      'JavaScript and Frontend Development',
      'Backend Development with Node.js',
      'REST API Design',
      'Git and Version Control',
      'Linux and Shell Scripting',
      'Cloud Computing Fundamentals',
      'Docker and Containerisation',
      'System Design for Scalable Applications',
      'Software Testing and Quality Assurance',
      'DevOps and CI/CD Pipelines',
      'Full-Stack Web Application Project',
      'Open Source Contribution Project',
      'Data Structures and Algorithms Interview Preparation',
      'Software Engineering Interview and Portfolio'
    ]
  },
  {
    id: 'ai', label: 'AI / ML', sub: 'Artificial Intelligence & Machine Learning',
    color: '#7c3aed', icon: 'AI', demand: 'Very High',
    life: 'phone cameras recognising faces and assistants answering questions',
    life2: 'recommendations, chatbots and self-driving features',
    titles: [
      'Mathematics for Artificial Intelligence',
      'Python for Artificial Intelligence',
      'Statistics and Probability for Machine Learning',
      'Data Preprocessing and Feature Engineering',
      'Supervised Learning Algorithms',
      'Unsupervised Learning and Clustering',
      'Model Evaluation and Validation',
      'Neural Networks Fundamentals',
      'Deep Learning with PyTorch',
      'Convolutional Neural Networks',
      'Recurrent Networks and Sequence Models',
      'Transformers and Attention Mechanisms',
      'Natural Language Processing',
      'Computer Vision',
      'Generative AI and Large Language Models',
      'Prompt Engineering for AI Applications',
      'Retrieval-Augmented Generation',
      'AI Agents and Tool Use',
      'Reinforcement Learning',
      'MLOps and Model Deployment',
      'Responsible AI and Model Bias',
      'Speech Recognition and Audio AI',
      'Recommendation Systems with AI',
      'End-to-End Machine Learning Project',
      'Generative AI Application Project',
      'AI Engineer Interview Preparation'
    ]
  },
  {
    id: 'cyber', label: 'Cyber Security', sub: 'Ethical Hacking, SOC & Defence',
    color: '#dc2626', icon: 'CYB', demand: 'Very High',
    life: 'your bank account and passwords staying safe from hackers',
    life2: 'companies stopping fraud and data leaks before they happen',
    titles: [
      'IT and Networking Fundamentals for Security',
      'Linux Administration for Security',
      'Network Protocols and Packet Analysis',
      'Cryptography Fundamentals',
      'Identity and Access Management',
      'Web Application Security',
      'OWASP Top 10 Vulnerabilities',
      'Penetration Testing Fundamentals',
      'Vulnerability Assessment and Scanning',
      'Security Operations Centre Fundamentals',
      'SIEM and Log Analysis',
      'Incident Response and Handling',
      'Digital Forensics',
      'Malware Analysis Fundamentals',
      'Cloud Security',
      'Mobile Application Security',
      'Social Engineering and Phishing Defence',
      'Security Governance, Risk and Compliance',
      'Ethical Hacking Lab Project',
      'SOC Investigation Project',
      'Security Certifications Roadmap: Security+ and CEH',
      'Cybersecurity Interview Preparation'
    ]
  },
  {
    id: 'data-science', label: 'Data Science', sub: 'Analytics, BI & Business Data',
    color: '#0891b2', icon: 'DS', demand: 'Very High',
    life: 'companies knowing which product will sell before launching it',
    life2: 'dashboards that show a business exactly where money is leaking',
    titles: [
      'Excel for Data Analysis',
      'Python for Data Analysis',
      'SQL for Data Analysts',
      'Statistics for Data Science',
      'Probability and Hypothesis Testing',
      'Data Cleaning with Pandas',
      'Exploratory Data Analysis',
      'Data Visualisation with Matplotlib and Seaborn',
      'Business Intelligence with Power BI',
      'Tableau Dashboard Development',
      'A/B Testing and Experiment Design',
      'Regression Analysis for Business',
      'Classification Models for Analysts',
      'Time Series Forecasting',
      'Big Data Fundamentals with Spark',
      'Data Warehousing and ETL Pipelines',
      'Product Analytics and Metrics',
      'Marketing Analytics',
      'Financial Data Analysis',
      'Capstone Data Analysis Project',
      'Data Analyst Portfolio Project',
      'Data Science Interview Preparation'
    ]
  },
  {
    id: 'aviation', label: 'Aviation', sub: 'Flying, Airports & Airlines',
    color: '#0284c7', icon: 'AV', demand: 'High',
    life: 'a flight taking off, cruising and landing safely on time',
    life2: 'airports moving thousands of passengers without chaos',
    titles: [
      'Introduction to Aviation and Aircraft Types',
      'Principles of Flight and Aerodynamics',
      'Aircraft Systems and Instruments',
      'Air Navigation Fundamentals',
      'Aviation Meteorology',
      'Air Traffic Control Basics',
      'Flight Planning and Performance',
      'Aviation Regulations and DGCA Rules',
      'Aircraft Maintenance Fundamentals',
      'Airport Operations Management',
      'Airline Ground Operations',
      'Cabin Crew Safety and Service',
      'Aviation Safety Management Systems',
      'Human Factors in Aviation',
      'Drone Operations and UAV Regulations',
      'Flight Simulator Training Project',
      'Airport Operations Case Project',
      'Aviation Career and Interview Preparation'
    ]
  },
  {
    id: 'civil', label: 'Civil Engineering', sub: 'Buildings, Roads & Structures',
    color: '#b45309', icon: 'CIV', demand: 'High',
    life: 'bridges, homes and highways standing strong for decades',
    life2: 'clean water reaching homes and roads surviving monsoon rains',
    titles: [
      'Engineering Mathematics for Civil Engineering',
      'Engineering Mechanics for Civil Engineers',
      'Surveying and Levelling',
      'Building Materials and Construction',
      'Strength of Materials',
      'Structural Analysis',
      'Concrete Technology',
      'Reinforced Concrete Design',
      'Steel Structures Design',
      'Geotechnical Engineering',
      'Foundation Engineering',
      'Transportation Engineering',
      'Highway Engineering',
      'Hydraulics and Fluid Mechanics for Civil Engineering',
      'Water Supply and Wastewater Engineering',
      'Environmental Engineering for Civil Projects',
      'Estimation, Costing and Valuation',
      'AutoCAD and Civil Drafting',
      'Building Design and Estimation Project',
      'Civil Engineering Site Interview Preparation'
    ]
  },
  {
    id: 'mechanical', label: 'Mechanical Engineering', sub: 'Machines, Engines & Manufacturing',
    color: '#475569', icon: 'MECH', demand: 'High',
    life: 'cars, fans, fridges and factory machines working smoothly',
    life2: 'engines giving more mileage with less fuel',
    titles: [
      'Engineering Drawing and Machine Drawing',
      'Workshop Technology and Manufacturing Processes',
      'Thermodynamics for Mechanical Engineers',
      'Fluid Mechanics and Hydraulic Machines',
      'Strength of Materials for Mechanical Design',
      'Theory of Machines',
      'Machine Design',
      'Heat and Mass Transfer',
      'Internal Combustion Engines',
      'Refrigeration and Air Conditioning',
      'Production Planning and Quality Control',
      'CAD Modelling with SolidWorks',
      'CAM and CNC Machining',
      'Robotics and Automation for Mechanical Engineers',
      'Automobile Engineering',
      'Power Plant Engineering',
      'Mechanical Vibrations',
      'Finite Element Analysis Basics',
      'Mechanical Design Capstone Project',
      'Mechanical Engineering Interview Preparation'
    ]
  },
  {
    id: 'ece', label: 'ECE', sub: 'Electronics & Communication',
    color: '#ca8a04', icon: 'ECE', demand: 'High',
    life: 'mobile signals, Wi-Fi and TV broadcasts reaching your home',
    life2: 'chips inside phones, TVs and smart devices',
    titles: [
      'Electronic Devices and Circuits',
      'Analog Electronic Circuits',
      'Digital Electronics and Logic Design',
      'Signals and Systems',
      'Network Theory for ECE',
      'Microprocessors and Microcontrollers',
      'Embedded Systems Programming',
      'Communication Systems Fundamentals',
      'Analog and Digital Communication',
      'Digital Signal Processing',
      'Control Systems for ECE',
      'VLSI Design Fundamentals',
      'Verilog and FPGA Design',
      'Antenna and Wave Propagation',
      'Microwave Engineering',
      'Internet of Things Systems',
      'PCB Design and Prototyping',
      'Wireless Communication and 5G',
      'Embedded IoT Capstone Project',
      'ECE Core Interview Preparation'
    ]
  },
  {
    id: 'electrical', label: 'Electrical Engineering', sub: 'Power, Motors & Renewables',
    color: '#eab308', icon: 'EE', demand: 'High',
    life: 'electricity reaching your home safely at the flip of a switch',
    life2: 'solar panels and motors running factories and farms',
    titles: [
      'Electric Circuits and Network Analysis',
      'Electrical Machines Fundamentals',
      'DC Machines and Transformers',
      'Induction and Synchronous Machines',
      'Power Systems Fundamentals',
      'Power Generation and Transmission',
      'Power System Protection',
      'Electrical Measurements and Instrumentation',
      'Power Electronics',
      'Electric Drives and Motor Control',
      'Renewable Energy Systems',
      'Solar Power Plant Design',
      'Smart Grids and Energy Management',
      'High Voltage Engineering',
      'Electrical Wiring and Safety Practices',
      'PLC and Industrial Automation',
      'Electrical Design Capstone Project',
      'Electrical Engineering Interview Preparation'
    ]
  },
  {
    id: 'hotel-management', label: 'Hotel Management', sub: 'Hospitality, Food & Guest Service',
    color: '#db2777', icon: 'HM', demand: 'High',
    life: 'a hotel stay where everything feels clean, tasty and effortless',
    life2: 'weddings, restaurants and resorts running like clockwork',
    titles: [
      'Introduction to Hospitality Industry',
      'Front Office Operations',
      'Housekeeping Operations',
      'Food and Beverage Service',
      'Culinary Arts Fundamentals',
      'Indian and Continental Cuisine',
      'Bakery and Confectionery',
      'Food Safety and Hygiene (HACCP)',
      'Hotel Accounting and Cost Control',
      'Hospitality Marketing and Sales',
      'Guest Relations and Communication Skills for Hospitality',
      'Event Management and Banqueting',
      'Revenue Management for Hotels',
      'Sustainable Hotel Operations',
      'Hotel Operations Internship Project',
      'Hotel Management Interview Preparation'
    ]
  },
  {
    id: 'arts-design', label: 'Arts & Design', sub: 'Graphic, UI/UX, Film & Fashion',
    color: '#9333ea', icon: 'ART', demand: 'High',
    life: 'posters, apps and videos that look beautiful and feel easy',
    life2: 'brands people remember from a single logo or colour',
    titles: [
      'Drawing and Sketching Fundamentals',
      'Colour Theory and Composition',
      'Typography and Layout Design',
      'Graphic Design with Photoshop',
      'Vector Illustration with Illustrator',
      'UI Design Fundamentals',
      'UX Research and User Journey Mapping',
      'Figma for Product Design',
      'Motion Graphics and Animation Basics',
      'Video Editing and Post-Production',
      'Photography and Visual Storytelling',
      'Brand Identity Design',
      'Packaging Design',
      'Fashion Design Fundamentals',
      'Interior Design Fundamentals',
      '3D Modelling and Texturing',
      'Design Portfolio Project',
      'Design Studio Interview Preparation'
    ]
  },
  {
    id: 'commerce-ca', label: 'Commerce & CA', sub: 'Accounting, Tax & Finance',
    color: '#059669', icon: 'CA', demand: 'Very High',
    life: 'businesses knowing their profit, tax and cash position clearly',
    life2: 'your salary slip, GST bill and investment returns making sense',
    titles: [
      'Financial Accounting Fundamentals',
      'Business Mathematics and Statistics for Commerce',
      'Microeconomics for Commerce Students',
      'Macroeconomics and Indian Economy',
      'Business Law and Company Law Basics',
      'Corporate Accounting',
      'Cost Accounting',
      'Management Accounting',
      'Income Tax Fundamentals',
      'Goods and Services Tax (GST)',
      'Auditing Principles',
      'Financial Management',
      'Banking and Financial Services',
      'Stock Market and Investment Basics',
      'Business Communication for Commerce Professionals',
      'Tally and Accounting Software',
      'CA Foundation Accounting Preparation',
      'CA Intermediate Taxation Preparation',
      'Commerce Capstone: Business Financial Analysis Project',
      'CA and Commerce Interview Preparation'
    ]
  },
  {
    id: 'medicine', label: 'Medicine', sub: 'MBBS, Clinical & Hospital Care',
    color: '#e11d48', icon: 'MED', demand: 'Very High',
    life: 'a doctor finding the real cause of your illness and treating it',
    life2: 'vaccines, surgeries and emergency care saving lives daily',
    titles: [
      'Human Anatomy',
      'Human Physiology',
      'Biochemistry for Medical Students',
      'Pathology Fundamentals',
      'Pharmacology for Medical Students',
      'Microbiology and Immunology for Medicine',
      'Community Medicine and Public Health',
      'Forensic Medicine and Toxicology',
      'General Medicine Clinical Approach',
      'General Surgery Fundamentals',
      'Obstetrics and Gynaecology',
      'Paediatrics and Child Health',
      'Ophthalmology Fundamentals',
      'ENT (Ear, Nose and Throat) Medicine',
      'Dermatology Fundamentals',
      'Psychiatry and Mental Health',
      'Radiology and Medical Imaging',
      'Emergency Medicine and First Response',
      'Clinical Case Discussion Project',
      'Hospital Internship Skills Project',
      'NEET PG Preparation Strategy',
      'Medical Residency Interview Preparation'
    ]
  },
  {
    id: 'law', label: 'Law', sub: 'Courts, Contracts & Legal Practice',
    color: '#334155', icon: 'LAW', demand: 'High',
    life: 'your rights being protected in property, job and family matters',
    life2: 'agreements and court cases being handled fairly and clearly',
    titles: [
      'Introduction to the Indian Legal System',
      'Constitutional Law of India',
      'Contract Law',
      'Law of Torts',
      'Criminal Law: Indian Penal Code and Bharatiya Nyaya Sanhita',
      'Criminal Procedure and Evidence Law',
      'Civil Procedure Code',
      'Family Law in India',
      'Property Law and Transfer of Property',
      'Company Law for Lawyers',
      'Administrative Law',
      'Labour and Industrial Law',
      'Intellectual Property Law',
      'Cyber Law and Data Protection Law',
      'Legal Drafting and Pleading',
      'Moot Court and Advocacy Skills',
      'Legal Internship and Chamber Practice Project',
      'Judiciary and Law Interview Preparation'
    ]
  },
  {
    id: 'agriculture', label: 'Agriculture', sub: 'Farming, Crops & Agri-Business',
    color: '#16a34a', icon: 'AGRI', demand: 'High',
    life: 'the rice, vegetables and milk on your plate reaching your home',
    life2: 'farmers earning more from the same land with less water',
    titles: [
      'Introduction to Agriculture and Farming Systems',
      'Soil Science and Soil Health',
      'Agronomy and Crop Production',
      'Horticulture and Vegetable Cultivation',
      'Plant Breeding and Seed Technology',
      'Plant Pathology and Crop Diseases',
      'Entomology and Pest Management',
      'Irrigation and Water Management for Farms',
      'Organic Farming Practices',
      'Dairy Farming and Animal Husbandry',
      'Poultry Farming Management',
      'Agricultural Economics and Farm Management',
      'Agri-Business and Marketing of Farm Produce',
      'Precision Farming and Agri-Tech Tools',
      'Farm Planning Capstone Project',
      'Agriculture Officer Interview Preparation'
    ]
  },
  {
    id: 'architecture', label: 'Architecture', sub: 'Building Design & Urban Planning',
    color: '#0f766e', icon: 'ARCH', demand: 'High',
    life: 'homes and offices that stay cool, bright and comfortable',
    life2: 'cities where traffic, parks and buildings fit together well',
    titles: [
      'Architectural Drawing and Drafting',
      'History of Architecture',
      'Building Construction Technology',
      'Structural Systems for Architects',
      'Climate Responsive Design',
      'Site Planning and Landscape Design',
      'Urban Planning Fundamentals',
      'Housing and Settlement Design',
      'Building Services: Plumbing, Lighting and Acoustics',
      'Sustainable and Green Building Design',
      'AutoCAD for Architects',
      'SketchUp and 3D Architectural Modelling',
      'Revit and Building Information Modelling (BIM)',
      'Interior Architecture and Space Planning',
      'Architectural Thesis Project',
      'Portfolio and Design Studio Project',
      'Professional Practice and Building Bylaws',
      'Architecture Interview and Portfolio Review'
    ]
  },
  {
    id: 'pharmacy', label: 'Pharmacy', sub: 'Medicines, Drugs & Patient Care',
    color: '#65a30d', icon: 'PHR', demand: 'High',
    life: 'the right medicine reaching you in the right dose, safely',
    life2: 'tablets and syrups being made pure and tested before sale',
    titles: [
      'Introduction to Pharmacy Profession',
      'Pharmaceutical Chemistry',
      'Pharmaceutics and Dosage Forms',
      'Human Anatomy and Physiology for Pharmacy',
      'Pharmacognosy and Herbal Drugs',
      'Pharmacology Fundamentals for Pharmacists',
      'Clinical Pharmacy and Patient Counselling',
      'Hospital and Community Pharmacy Practice',
      'Pharmaceutical Analysis and Quality Control',
      'Industrial Pharmacy and Drug Manufacturing',
      'Regulatory Affairs and Drug Laws in India',
      'Pharmacovigilance and Drug Safety',
      'Biotechnology in Pharmaceutical Sciences',
      'Pharmacy Store Management Project',
      'Drug Information and Case Study Project',
      'Pharmacist Interview and Licensing Preparation'
    ]
  },
  {
    id: 'biotechnology', label: 'Biotechnology', sub: 'Genetics, Labs & Life Sciences',
    color: '#15803d', icon: 'BIO', demand: 'High',
    life: 'vaccines, insulin and disease tests being developed in labs',
    life2: 'crops resisting pests and tests detecting illness early',
    titles: [
      'Cell Biology and Molecular Biology Fundamentals',
      'Genetics and Genomics',
      'Biochemistry for Biotechnology',
      'Microbiology for Biotechnology',
      'Recombinant DNA Technology',
      'PCR and Molecular Diagnostics',
      'Bioinformatics and Sequence Analysis',
      'Immunology and Vaccine Technology',
      'Fermentation Technology and Bioprocess Engineering',
      'Plant Biotechnology and Tissue Culture',
      'Animal Biotechnology',
      'Environmental Biotechnology',
      'Biostatistics for Life Sciences',
      'Research Methodology and Scientific Writing for Biotech',
      'Biotechnology Lab Capstone Project',
      'Biotechnology Interview and Research Career Preparation'
    ]
  },
  {
    id: 'languages', label: 'Languages', sub: 'Spoken, Regional & Foreign Languages',
    color: '#ea580c', icon: 'LANG', demand: 'High',
    life: 'talking confidently with people from other states and countries',
    life2: 'jobs, travel and friendships opening up through a new language',
    titles: [
      'English Grammar Foundations',
      'Spoken English for Beginners',
      'English Conversation and Fluency Practice',
      'Business English Communication',
      'Hindi Language and Devanagari Script',
      'Spoken Hindi for Everyday Use',
      'Telugu Language and Script Basics',
      'Spoken Telugu Conversation Practice',
      'Tamil Language Foundations',
      'Kannada Language Foundations',
      'Malayalam Language Foundations',
      'Marathi Language Foundations',
      'Bengali Language Foundations',
      'French Language for Beginners (A1-A2)',
      'German Language for Beginners (A1-A2)',
      'Spanish Language for Beginners (A1-A2)',
      'Japanese Language and JLPT N5 Preparation',
      'Korean Language and TOPIK Preparation',
      'IELTS English Test Preparation',
      'Language Tutor and Translator Career Preparation'
    ]
  },
  {
    id: 'government-exams', label: 'Government Exams', sub: 'UPSC, SSC, Banking, Railways & State PSC',
    color: '#92400e', icon: 'GOVT', demand: 'Very High',
    life: 'getting a secure government job through a fair competitive exam',
    life2: 'understanding your country, its laws and its economy deeply',
    titles: [
      'Indian Polity and Constitution for Competitive Exams',
      'Indian History for Government Exams',
      'Indian Geography and Maps',
      'General Science for Competitive Exams',
      'Quantitative Aptitude Foundations',
      'Arithmetic and Numerical Ability Practice',
      'Logical Reasoning and Analytical Ability',
      'English Language for Competitive Exams',
      'Current Affairs and General Knowledge',
      'Indian Economy for Competitive Exams',
      'Environment and Ecology for UPSC and SSC',
      'SSC CGL Preparation Roadmap',
      'Banking Exams (IBPS and SBI) Preparation',
      'Railway Exams (RRB) Preparation',
      'UPSC Civil Services Prelims Preparation',
      'UPSC Mains Answer Writing Practice',
      'State PSC Preparation Strategy',
      'Police and Defence Exams Preparation',
      'Teaching Exams (CTET and TET) Preparation',
      'Group Discussion and Personal Interview Skills',
      'Mock Test and Revision Sprint Project',
      'Exam Hall Strategy and Time Management Project',
      'Government Job Interview Preparation'
    ]
  },
  {
    id: 'space', label: 'Space / ISRO', sub: 'Rockets, Satellites & Space Missions',
    color: '#1e3a8a', icon: 'SPACE', demand: 'High',
    life: 'weather forecasts, maps and TV signals coming from satellites above Earth',
    life2: 'Indian rockets placing satellites in orbit and missions reaching the Moon',
    titles: [
      'Introduction to Space Science and Astronomy',
      'Physics and Mathematics for Space Technology',
      'Orbital Mechanics and Astrodynamics',
      'Rocket Propulsion Fundamentals',
      'Satellite Systems and Spacecraft Design',
      'Space Mission Planning and Trajectory Design',
      'Remote Sensing and Earth Observation',
      'Satellite Communication Systems',
      'Navigation Systems and GPS Technology',
      'Space Materials and Thermal Protection',
      'Launch Vehicles and ISRO Missions',
      'CubeSat Design and Build Project',
      'Space Data Analysis Capstone Project',
      'ISRO Scientist Interview and Space Career Preparation'
    ]
  },
  {
    id: 'defence', label: 'Defence', sub: 'Indian Armed Forces, NDA & Security Services',
    color: '#3f6212', icon: 'DEF', demand: 'High',
    life: 'soldiers, sailors and airmen protecting the country day and night',
    life2: 'rescue teams reaching people first during floods and disasters',
    titles: [
      'Introduction to Indian Armed Forces and Defence Services',
      'Physical Fitness and Military Conditioning',
      'Leadership and Officer-Like Qualities',
      'Military History and Strategic Studies',
      'Map Reading and Field Navigation',
      'Weapon Systems and Defence Technology',
      'Naval Operations and Maritime Security',
      'Air Force Operations and Air Defence',
      'Army Tactics and Battlefield Communication',
      'Defence Logistics and Supply Chain Operations',
      'Cyber Warfare and Information Operations',
      'Disaster Relief and Humanitarian Operations',
      'SSB Mock Selection Project: Screening, GTO Tasks and Psychology Tests',
      'NDA, CDS and AFCAT Interview and Defence Career Preparation'
    ]
  },
  {
    id: 'banking-finance', label: 'Banking & Finance', sub: 'Banks, Markets, Insurance & Fintech',
    color: '#0e7490', icon: 'BANK', demand: 'Very High',
    life: 'your savings, loans and UPI payments moving safely through banks',
    life2: 'families planning investments, insurance and retirement with confidence',
    titles: [
      'Introduction to Banking and Indian Financial System',
      'Money, Credit and Reserve Bank of India',
      'Retail Banking and Customer Accounts',
      'Loans, Credit Appraisal and Risk Assessment',
      'Financial Statements Analysis for Bankers',
      'Investment Products: Mutual Funds and Bonds',
      'Stock Market Operations and Trading Fundamentals',
      'Insurance Principles and Risk Management',
      'Digital Banking, UPI and Fintech Services',
      'Treasury, Forex and Trade Finance',
      'Banking Regulations, KYC and Anti-Money Laundering',
      'Personal Finance and Wealth Planning Project',
      'Bank Branch Operations Simulation Project',
      'Banking and Finance Interview Preparation'
    ]
  },
  {
    id: 'digital-marketing', label: 'Digital Marketing', sub: 'SEO, Ads, Social Media & Analytics',
    color: '#c2410c', icon: 'DMKT', demand: 'Very High',
    life: 'small shops and creators reaching customers through phones and search',
    life2: 'ads and posts turning viewers into buyers without a physical store',
    titles: [
      'Digital Marketing Foundations and Online Consumer Behaviour',
      'Website and Landing Page Fundamentals for Marketers',
      'Search Engine Optimisation (SEO) Fundamentals',
      'Keyword Research and Content Strategy',
      'Google Ads and Search Advertising',
      'Social Media Marketing and Content Calendars',
      'Instagram, YouTube and Short-Form Video Marketing',
      'Email Marketing and Marketing Automation',
      'Influencer Marketing and Brand Collaborations',
      'Web Analytics with Google Analytics',
      'Conversion Rate Optimisation and A/B Testing for Marketing',
      'E-commerce and Marketplace Marketing',
      'Integrated Digital Campaign Capstone Project',
      'Digital Marketing Interview and Portfolio Preparation'
    ]
  }
];

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function levelFor(step, total) {
  if (step > total - 2) return 'Career Ready';
  const ratio = step / total;
  if (ratio <= 0.34) return 'Foundation';
  if (ratio <= 0.67) return 'Intermediate';
  return 'Advanced';
}

// One real-life line per subject, templated by domain so every line is
// distinct (it names the subject) without hand-writing 455 sentences.
function laymanFor(def, title, step) {
  const life = step % 2 === 0 ? def.life2 : def.life;
  const templates = [
    `In real life, ${title} sits behind ${life}.`,
    `${title} is one of the skills that makes ${life} possible.`,
    `When you see ${life}, ${title} is part of the work happening behind it.`,
    `${title} connects classroom learning to ${life}.`
  ];
  return templates[(step - 1) % templates.length];
}

function expandCareer(def) {
  const total = def.titles.length;
  return def.titles.map((title, index) => {
    const step = index + 1;
    const isProject = /project|portfolio|capstone/i.test(title);
    return {
      id: `${def.id}-${slugify(title)}`,
      title,
      career: def.id,
      level: levelFor(step, total),
      step,
      chapters: 6 + ((step * 3) % 11),
      projects: isProject ? 3 : 1 + ((step - 1) % 2),
      demand: def.demand,
      layman: laymanFor(def, title, step),
      cost: step <= 3 ? 0 : 40 + ((step * 7) % 51),
      earn: 100
    };
  });
}

export const MEGA_SUBJECTS = CAREER_DEFS.flatMap(expandCareer);

export const MEGA_CAREERS = CAREER_DEFS.map((def) => ({
  id: def.id,
  label: def.label,
  sub: def.sub,
  color: def.color,
  icon: def.icon,
  subjects: MEGA_SUBJECTS.filter((s) => s.career === def.id).map((s) => s.id)
}));

export const SUBJECT_COUNT = MEGA_SUBJECTS.length;

export function subjectsForCareer(id) {
  return MEGA_SUBJECTS
    .filter((s) => s.career === id)
    .sort((a, b) => a.step - b.step);
}
