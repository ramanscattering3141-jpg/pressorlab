# PressorLab V2 — sources for every value in the model

This file is generated from the source code by `v2/tests/sources.test.ts`. Do not edit it by hand: edit the constant, its note or its citation, then regenerate. The test fails if the two disagree.

This is an educational simulator, not a medical device and not a clinical decision-support system. Nothing below is a dosing recommendation.

## How to read it

Every physiological constant carries one of three labels.

- **measured** (13 constants) — a value with a reasonably well-established range in human physiology. The note names the kind of study it comes from.
- **derived** (11) — not measured anywhere. Fixed by requiring the model to reproduce a normal resting circulation; change another constant and this one has to move.
- **assumption** (61) — chosen by us so the model behaves sensibly. The magnitude is not established. These are the numbers to argue with.

The receptor parameters in the next section are **not** measured receptor affinities, and are labelled as assumptions throughout the interface for that reason. They are dose–response parameters chosen so that each drug’s receptor profile turns on across its clinical infusion range in the order human studies describe. The coupling gains in section 3, which decide what occupying a receptor actually does, are assumptions in the same sense and for the same reason.

## 1. Clinical evidence

Every reference the laboratory cites, 68 in all. Each was looked up on PubMed — PMID, title, first author, journal, year, volume, pages and DOI — before it was added, and each was re-checked for errata and retractions in December 2026.

| Key | Kind | Citation | PubMed | DOI | Correction |
| --- | --- | --- | --- | --- | --- |
| `ssc2026` | guideline | Prescott HC, Antonelli M, Alhazzani W, et al. Surviving Sepsis Campaign: international guidelines for management of sepsis and septic shock 2026. Intensive Care Med 2026;52(5):863-936. | [41870560](https://pubmed.ncbi.nlm.nih.gov/41870560/) | [10.1007/s00134-026-08361-1](https://doi.org/10.1007/s00134-026-08361-1) | erratum: Publisher Correction. Intensive Care Med 2026;52(6):1411-1413 |
| `ssc2026ccm` | guideline | Prescott HC, Antonelli M, Alhazzani W, et al. Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock 2026. Crit Care Med 2026;54(4):725-812. | [41869847](https://pubmed.ncbi.nlm.nih.gov/41869847/) | [10.1097/CCM.0000000000007075](https://doi.org/10.1097/CCM.0000000000007075) | — |
| `ssc2026exec` | guideline | Prescott HC, Antonelli M, Alhazzani W, et al. Executive Summary: Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock 2026. Crit Care Med 2026;54(4):715-724. | [41869831](https://pubmed.ncbi.nlm.nih.gov/41869831/) | [10.1097/CCM.0000000000007089](https://doi.org/10.1097/CCM.0000000000007089) | — |
| `ssc2021` | guideline | Evans L, Rhodes A, Alhazzani W, et al. Surviving Sepsis Campaign: international guidelines for management of sepsis and septic shock 2021. Intensive Care Med 2021;47(11):1181-1247. | [34599691](https://pubmed.ncbi.nlm.nih.gov/34599691/) | [10.1007/s00134-021-06506-y](https://doi.org/10.1007/s00134-021-06506-y) | — |
| `debacker2010` | rct | De Backer D, Biston P, Devriendt J, et al. Comparison of dopamine and norepinephrine in the treatment of shock. N Engl J Med 2010;362(9):779-89. | [20200382](https://pubmed.ncbi.nlm.nih.gov/20200382/) | [10.1056/NEJMoa0907118](https://doi.org/10.1056/NEJMoa0907118) | — |
| `russell2008` | rct | Russell JA, Walley KR, Singer J, et al. Vasopressin versus norepinephrine infusion in patients with septic shock. N Engl J Med 2008;358(9):877-87. | [18305265](https://pubmed.ncbi.nlm.nih.gov/18305265/) | [10.1056/NEJMoa067373](https://doi.org/10.1056/NEJMoa067373) | — |
| `gordon2016` | rct | Gordon AC, Mason AJ, Thirunavukkarasu N, et al. Effect of early vasopressin vs norepinephrine on kidney failure in patients with septic shock: the VANISH randomized clinical trial. JAMA 2016;316(5):509-18. | [27483065](https://pubmed.ncbi.nlm.nih.gov/27483065/) | [10.1001/jama.2016.10485](https://doi.org/10.1001/jama.2016.10485) | — |
| `mathew2021` | rct | Mathew R, Di Santo P, Jung RG, et al. Milrinone as compared with dobutamine in the treatment of cardiogenic shock. N Engl J Med 2021;385(6):516-525. | [34347952](https://pubmed.ncbi.nlm.nih.gov/34347952/) | [10.1056/NEJMoa2026845](https://doi.org/10.1056/NEJMoa2026845) | — |
| `levy2018` | rct | Levy B, Clere-Jehl R, Legras A, et al. Epinephrine versus norepinephrine for cardiogenic shock after acute myocardial infarction. J Am Coll Cardiol 2018;72(2):173-182. | [29976291](https://pubmed.ncbi.nlm.nih.gov/29976291/) | [10.1016/j.jacc.2018.04.051](https://doi.org/10.1016/j.jacc.2018.04.051) | — |
| `annane2007` | rct | Annane D, Vignon P, Renault A, et al. Norepinephrine plus dobutamine versus epinephrine alone for management of septic shock: a randomised trial. Lancet 2007;370(9588):676-84. | [17720019](https://pubmed.ncbi.nlm.nih.gov/17720019/) | [10.1016/S0140-6736(07)61344-0](https://doi.org/10.1016/S0140-6736(07)61344-0) | erratum: Erratum. Lancet 2007;370(9592):1034 |
| `myburgh2008` | rct | Myburgh JA, Higgins A, Jovanovska A, et al. A comparison of epinephrine and norepinephrine in critically ill patients. Intensive Care Med 2008;34(12):2226-34. | [18654759](https://pubmed.ncbi.nlm.nih.gov/18654759/) | [10.1007/s00134-008-1219-0](https://doi.org/10.1007/s00134-008-1219-0) | — |
| `leopold2018` | meta-analysis | Léopold V, Gayat E, Pirracchio R, et al. Epinephrine and short-term survival in cardiogenic shock: an individual data meta-analysis of 2583 patients. Intensive Care Med 2018;44(6):847-856. | [29858926](https://pubmed.ncbi.nlm.nih.gov/29858926/) | [10.1007/s00134-018-5222-9](https://doi.org/10.1007/s00134-018-5222-9) | erratum: Correction. Intensive Care Med 2018;44(11):2022-2023 |
| `morelli2008` | rct | Morelli A, Ertmer C, Rehberg S, et al. Phenylephrine versus norepinephrine for initial hemodynamic support of patients with septic shock: a randomized, controlled trial. Crit Care 2008;12(6):R143. | [19017409](https://pubmed.ncbi.nlm.nih.gov/19017409/) | [10.1186/cc7121](https://doi.org/10.1186/cc7121) | — |
| `levy1997` | rct | Levy B, Bollaert PE, Charpentier C, et al. Comparison of norepinephrine and dobutamine to epinephrine for hemodynamics, lactate metabolism, and gastric tonometric variables in septic shock: a prospective, randomized study. Intensive Care Med 1997;23(3):282-7. | [9083230](https://pubmed.ncbi.nlm.nih.gov/9083230/) | [10.1007/s001340050329](https://doi.org/10.1007/s001340050329) | — |
| `levy2005` | physiology | Levy B, Gibot S, Franck P, Cravoisy A, Bollaert PE Relation between muscle Na+K+ ATPase activity and raised lactate concentrations in septic shock: a prospective study. Lancet 2005;365(9462):871-5. | [15752531](https://pubmed.ncbi.nlm.nih.gov/15752531/) | [10.1016/S0140-6736(05)71045-X](https://doi.org/10.1016/S0140-6736(05)71045-X) | erratum: Erratum. Lancet 2005;366(9480):122 |
| `lamontagne2020` | rct | Lamontagne F, Richards-Belle A, Thomas K, et al. Effect of reduced exposure to vasopressors on 90-day mortality in older critically ill patients with vasodilatory hypotension: a randomized clinical trial. JAMA 2020;323(10):938-949. | [32049269](https://pubmed.ncbi.nlm.nih.gov/32049269/) | [10.1001/jama.2020.0930](https://doi.org/10.1001/jama.2020.0930) | — |
| `guyton1955` | physiology | Guyton AC Determination of cardiac output by equating venous return curves with cardiac response curves. Physiol Rev 1955;35(1):123-9. | [14356924](https://pubmed.ncbi.nlm.nih.gov/14356924/) | [10.1152/physrev.1955.35.1.123](https://doi.org/10.1152/physrev.1955.35.1.123) | — |
| `goradia2021` | review | Goradia S, Sardaneh AA, Narayan SW, Penm J, Patanwala AE Vasopressor dose equivalence: a scoping review and suggested formula. J Crit Care 2021;61:233-240. | [33220576](https://pubmed.ncbi.nlm.nih.gov/33220576/) | [10.1016/j.jcrc.2020.11.002](https://doi.org/10.1016/j.jcrc.2020.11.002) | — |
| `beregovich1975` | pharmacology | Beregovich J, Bianchi C, D’Angelo R, Diaz R, Rubler S Haemodynamic effects of a new inotropic agent (dobutamine) in chronic cardiac failure. Br Heart J 1975;37(6):629-34. | [1148061](https://pubmed.ncbi.nlm.nih.gov/1148061/) | [10.1136/hrt.37.6.629](https://doi.org/10.1136/hrt.37.6.629) | — |
| `chamberlain1980` | pharmacology | Chamberlain JH, Pepper JR, Yates AK Dobutamine, isoprenaline and dopamine in patients after open heart surgery. Intensive Care Med 1980;7(1):5-10. | [7451724](https://pubmed.ncbi.nlm.nih.gov/7451724/) | [10.1007/BF01692914](https://doi.org/10.1007/BF01692914) | — |
| `magnani1977` | pharmacology | Magnani B, Ambrosioni E, Branzi A, Picchio F, Capitanucci P Haemodynamic effects of dobutamine in patients with coronary artery disease. J Int Med Res 1977;5(1):10-7. | [838109](https://pubmed.ncbi.nlm.nih.gov/838109/) | [10.1177/030006057700500102](https://doi.org/10.1177/030006057700500102) | — |
| `colucci1989` | pharmacology | Colucci WS Myocardial and vascular actions of milrinone. Eur Heart J 1989;10 Suppl C:32-8. | [2680495](https://pubmed.ncbi.nlm.nih.gov/2680495/) | [10.1093/eurheartj/10.suppl_c.32](https://doi.org/10.1093/eurheartj/10.suppl_c.32) | — |
| `shebuski1987` | pharmacology | Shebuski RJ, Fujita T, Ruffolo RR Interaction of dopamine, (±)-dobutamine and the (−)-enantiomer of dobutamine with alpha- and beta-adrenoceptors in the pulmonary circulation of the dog. Pharmacology 1987;34(4):201-12. | [3037572](https://pubmed.ncbi.nlm.nih.gov/3037572/) | [10.1159/000138270](https://doi.org/10.1159/000138270) | — |
| `escPe2019` | guideline | Konstantinides SV, Meyer G, Becattini C, et al. 2019 ESC Guidelines for the diagnosis and management of acute pulmonary embolism developed in collaboration with the European Respiratory Society (ERS). Eur Heart J 2020;41(4):543-603. | [31504429](https://pubmed.ncbi.nlm.nih.gov/31504429/) | [10.1093/eurheartj/ehz405](https://doi.org/10.1093/eurheartj/ehz405) | — |
| `dribin2025` | guideline | Dribin TE, Muraro A, Camargo CA, et al. Anaphylaxis definition, overview, and clinical support tool: 2024 consensus report — a GA²LEN project. J Allergy Clin Immunol 2025;156(2):406-417.e6. | [39880313](https://pubmed.ncbi.nlm.nih.gov/39880313/) | [10.1016/j.jaci.2025.01.021](https://doi.org/10.1016/j.jaci.2025.01.021) | — |
| `heusch1990` | physiology | Heusch G Alpha-adrenergic mechanisms in myocardial ischemia. Circulation 1990;81(1):1-13. | [1967557](https://pubmed.ncbi.nlm.nih.gov/1967557/) | [10.1161/01.cir.81.1.1](https://doi.org/10.1161/01.cir.81.1.1) | — |
| `doddo1996` | physiology | Dodd-o JM, Gwirtz PA Coronary alpha 1-adrenergic constrictor tone varies with intensity of exercise. Med Sci Sports Exerc 1996;28(1):62-71. | [8775356](https://pubmed.ncbi.nlm.nih.gov/8775356/) | [10.1097/00005768-199601000-00015](https://doi.org/10.1097/00005768-199601000-00015) | — |
| `bache1987` | physiology | Bache RJ, Dai XZ, Herzog CA, Schwartz JS Effects of nonselective and selective alpha 1-adrenergic blockade on coronary blood flow during exercise. Circ Res 1987;61(5 Pt 2):II36-41. | [2822283](https://pubmed.ncbi.nlm.nih.gov/2822283/) | — | — |
| `silke1987` | pharmacology | Silke B, Verma SP, Midtbo KA, Reynolds G, Taylor SH Comparative haemodynamic dose-response effects of dobutamine and amrinone in left ventricular failure complicating acute myocardial infarction. J Cardiovasc Pharmacol 1987;9(1):19-25. | [2434789](https://pubmed.ncbi.nlm.nih.gov/2434789/) | — | — |
| `magder2016` | review | Magder S Volume and its relationship to cardiac output and venous return. Crit Care 2016;20(1):271. | [27613307](https://pubmed.ncbi.nlm.nih.gov/27613307/) | [10.1186/s13054-016-1438-7](https://doi.org/10.1186/s13054-016-1438-7) | erratum: Erratum. Crit Care 2017;21(1):16 |
| `suga1974` | physiology | Suga H, Sagawa K, Shoukas AA Instantaneous pressure-volume relationships and their ratio in the excised, supported canine left ventricle. Circ Res 1974;35(1):117-26. | [4841253](https://pubmed.ncbi.nlm.nih.gov/4841253/) | [10.1161/01.res.35.1.117](https://doi.org/10.1161/01.res.35.1.117) | — |
| `rothe1983` | physiology | Rothe CF Reflex control of veins and vascular capacitance. Physiol Rev 1983;63(4):1281-342. | [6361810](https://pubmed.ncbi.nlm.nih.gov/6361810/) | [10.1152/physrev.1983.63.4.1281](https://doi.org/10.1152/physrev.1983.63.4.1281) | — |
| `brigham1979` | physiology | Brigham KL, Bowers R, Haynes J Increased sheep lung vascular permeability caused by Escherichia coli endotoxin. Circ Res 1979;45(2):292-7. | [376174](https://pubmed.ncbi.nlm.nih.gov/376174/) | [10.1161/01.res.45.2.292](https://doi.org/10.1161/01.res.45.2.292) | — |
| `prioli1998` | physiology | Prioli A, Marino P, Lanzoni L, Zardini P Increasing degrees of left ventricular filling impairment modulate left atrial function in humans. Am J Cardiol 1998;82(6):756-61. | [9761086](https://pubmed.ncbi.nlm.nih.gov/9761086/) | [10.1016/s0002-9149(98)00452-4](https://doi.org/10.1016/s0002-9149(98)00452-4) | — |
| `ronco1993` | physiology | Ronco JJ, Fenwick JC, Tweeddale MG, Wiggs BR, Phang PT, Cooper DJ, Cunningham KF, Russell JA, Walley KR Identification of the critical oxygen delivery for anaerobic metabolism in critically ill septic and nonseptic humans. JAMA 1993;270(14):1724-30. | [8411504](https://pubmed.ncbi.nlm.nih.gov/8411504/) | — | — |
| `chemla1998` | physiology | Chemla D, Hébert JL, Coirault C, Zamani K, Suard I, Colin P, Lecarpentier Y Total arterial compliance estimated by stroke volume-to-aortic pulse pressure ratio in humans. American Journal of Physiology 1998;274(2):H500-5. | [9486253](https://pubmed.ncbi.nlm.nih.gov/9486253/) | [10.1152/ajpheart.1998.274.2.H500](https://doi.org/10.1152/ajpheart.1998.274.2.H500) | — |
| `shimizu1986` | physiology | Shimizu S, Enoki Y, Kohzuki H, Ohga Y, Sakata S Determination of Hüfner's factor and inactive hemoglobins in human, canine, and murine blood. Japanese Journal of Physiology 1986;36(5):1047-51. | [3560533](https://pubmed.ncbi.nlm.nih.gov/3560533/) | [10.2170/jjphysiol.36.1047](https://doi.org/10.2170/jjphysiol.36.1047) | — |
| `dijkhuizen1977` | physiology | Dijkhuizen P, Buursma A, Fongers TM, Gerding AM, Oeseburg B, Zijlstra WG The oxygen binding capacity of human haemoglobin. Hüfner's factor redetermined. Pflügers Archiv 1977;369(3):223-31. | [561369](https://pubmed.ncbi.nlm.nih.gov/561369/) | [10.1007/BF00582188](https://doi.org/10.1007/BF00582188) | — |
| `sunagawa1983` | physiology | Sunagawa K, Maughan WL, Burkhoff D, Sagawa K Left ventricular interaction with arterial load studied in isolated canine ventricle. Am J Physiol 1983;245(5 Pt 1):H773-80. | [6638199](https://pubmed.ncbi.nlm.nih.gov/6638199/) | [10.1152/ajpheart.1983.245.5.H773](https://doi.org/10.1152/ajpheart.1983.245.5.H773) | — |
| `burkhoff1986` | physiology | Burkhoff D, Sagawa K Ventricular efficiency predicted by an analytical model. Am J Physiol 1986;250(6 Pt 2):R1021-7. | [3717375](https://pubmed.ncbi.nlm.nih.gov/3717375/) | [10.1152/ajpregu.1986.250.6.R1021](https://doi.org/10.1152/ajpregu.1986.250.6.R1021) | — |
| `sunagawa1985` | physiology | Sunagawa K, Maughan WL, Sagawa K Optimal arterial resistance for the maximal stroke work studied in isolated canine left ventricle. Circ Res 1985;56(4):586-95. | [3978773](https://pubmed.ncbi.nlm.nih.gov/3978773/) | [10.1161/01.res.56.4.586](https://doi.org/10.1161/01.res.56.4.586) | — |
| `smith2004` | physiology | Smith BW, Chase JG, Nokes RI, Shaw GM, Wake G Minimal haemodynamic system model including ventricular interaction and valve dynamics. Med Eng Phys 2004;26(2):131-9. | [15036180](https://pubmed.ncbi.nlm.nih.gov/15036180/) | [10.1016/j.medengphy.2003.10.001](https://doi.org/10.1016/j.medengphy.2003.10.001) | — |
| `persichini2012` | physiology | Persichini R, Silva S, Teboul JL, et al. Effects of norepinephrine on mean systemic pressure and venous return in human septic shock. Crit Care Med 2012;40(12):3146-53. | [22926333](https://pubmed.ncbi.nlm.nih.gov/22926333/) | [10.1097/CCM.0b013e318260c6c3](https://doi.org/10.1097/CCM.0b013e318260c6c3) | — |
| `monnet2011` | physiology | Monnet X, Jabot J, Maizel J, Richard C, Teboul JL Norepinephrine increases cardiac preload and reduces preload dependency assessed by passive leg raising in septic shock patients. Crit Care Med 2011;39(4):689-94. | [21263328](https://pubmed.ncbi.nlm.nih.gov/21263328/) | [10.1097/CCM.0b013e318206d2a3](https://doi.org/10.1097/CCM.0b013e318206d2a3) | — |
| `hamzaoui2010` | physiology | Hamzaoui O, Georger JF, Monnet X, et al. Early administration of norepinephrine increases cardiac preload and cardiac output in septic patients with life-threatening hypotension. Crit Care 2010;14(4):R142. | [20670424](https://pubmed.ncbi.nlm.nih.gov/20670424/) | [10.1186/cc9207](https://doi.org/10.1186/cc9207) | — |
| `thiele2011a` | review | Thiele RH, Nemergut EC, Lynch C 3rd The physiologic implications of isolated alpha(1) adrenergic stimulation. Anesth Analg 2011;113(2):284-96. | [21519050](https://pubmed.ncbi.nlm.nih.gov/21519050/) | [10.1213/ANE.0b013e3182124c0e](https://doi.org/10.1213/ANE.0b013e3182124c0e) | — |
| `thiele2011b` | review | Thiele RH, Nemergut EC, Lynch C 3rd The clinical implications of isolated alpha(1) adrenergic stimulation. Anesth Analg 2011;113(2):297-304. | [21519053](https://pubmed.ncbi.nlm.nih.gov/21519053/) | [10.1213/ANE.0b013e3182120ca5](https://doi.org/10.1213/ANE.0b013e3182120ca5) | — |
| `cannesson2012` | physiology | Cannesson M, Jian Z, Chen G, Vu TQ, Hatib F Effects of phenylephrine on cardiac output and venous return depend on the position of the heart on the Frank-Starling relationship. J Appl Physiol (1985) 2012;113(2):281-9. | [22556399](https://pubmed.ncbi.nlm.nih.gov/22556399/) | [10.1152/japplphysiol.00126.2012](https://doi.org/10.1152/japplphysiol.00126.2012) | — |
| `rebet2016` | physiology | Rebet O, Andremont O, Gérard JL, et al. Preload dependency determines the effects of phenylephrine on cardiac output in anaesthetised patients: a prospective observational study. Eur J Anaesthesiol 2016;33(9):638-44. | [27164015](https://pubmed.ncbi.nlm.nih.gov/27164015/) | [10.1097/EJA.0000000000000470](https://doi.org/10.1097/EJA.0000000000000470) | — |
| `kalmar2018` | physiology | Kalmar AF, Allaert S, Pletinckx P, et al. Phenylephrine increases cardiac output by raising cardiac preload in patients with anesthesia induced hypotension. J Clin Monit Comput 2018;32(6):969-976. | [29569112](https://pubmed.ncbi.nlm.nih.gov/29569112/) | [10.1007/s10877-018-0126-3](https://doi.org/10.1007/s10877-018-0126-3) | — |
| `currigan2014` | pharmacology | Currigan DA, Hughes RJ, Wright CE, Angus JA, Soeding PF Vasoconstrictor responses to vasopressor agents in human pulmonary and radial arteries: an in vitro study. Anesthesiology 2014;121(5):930-6. | [25198173](https://pubmed.ncbi.nlm.nih.gov/25198173/) | [10.1097/ALN.0000000000000430](https://doi.org/10.1097/ALN.0000000000000430) | — |
| `ghignone1984` | physiology | Ghignone M, Girling L, Prewitt RM Volume expansion versus norepinephrine in treatment of a low cardiac output complicating an acute increase in right ventricular afterload in dogs. Anesthesiology 1984;60(2):132-5. | [6198941](https://pubmed.ncbi.nlm.nih.gov/6198941/) | [10.1097/00000542-198402000-00009](https://doi.org/10.1097/00000542-198402000-00009) | — |
| `ruffolo1987` | pharmacology | Ruffolo RR Jr The pharmacology of dobutamine. Am J Med Sci 1987;294(4):244-8. | [3310640](https://pubmed.ncbi.nlm.nih.gov/3310640/) | [10.1097/00000441-198710000-00005](https://doi.org/10.1097/00000441-198710000-00005) | — |
| `bailey1994` | pharmacology | Bailey JM, Levy JH, Kikura M, Szlam F, Hug CC Jr Pharmacokinetics of intravenous milrinone in patients undergoing cardiac surgery. Anesthesiology 1994;81(3):616-22. | [8092507](https://pubmed.ncbi.nlm.nih.gov/8092507/) | [10.1097/00000542-199409000-00014](https://doi.org/10.1097/00000542-199409000-00014) | — |
| `woolfrey1995` | pharmacology | Woolfrey SG, Hegbrant J, Thysell H, et al. Dose regimen adjustment for milrinone in congestive heart failure patients with moderate and severe renal failure. J Pharm Pharmacol 1995;47(8):651-5. | [8583366](https://pubmed.ncbi.nlm.nih.gov/8583366/) | [10.1111/j.2042-7158.1995.tb05853.x](https://doi.org/10.1111/j.2042-7158.1995.tb05853.x) | — |
| `cox2013` | pharmacology | Cox ZL, Calcutt MW, Morrison TB, et al. Elevation of plasma milrinone concentrations in stage D heart failure associated with renal dysfunction. J Cardiovasc Pharmacol Ther 2013;18(5):433-8. | [23695773](https://pubmed.ncbi.nlm.nih.gov/23695773/) | [10.1177/1074248413489773](https://doi.org/10.1177/1074248413489773) | — |
| `russell2019` | review | Russell JA Vasopressor therapy in critically ill patients with shock. Intensive Care Med 2019;45(11):1503-1517. | [31646370](https://pubmed.ncbi.nlm.nih.gov/31646370/) | [10.1007/s00134-019-05801-z](https://doi.org/10.1007/s00134-019-05801-z) | — |
| `hollenberg2011` | review | Hollenberg SM Vasoactive drugs in circulatory shock. Am J Respir Crit Care Med 2011;183(7):847-55. | [21097695](https://pubmed.ncbi.nlm.nih.gov/21097695/) | [10.1164/rccm.201006-0972CI](https://doi.org/10.1164/rccm.201006-0972CI) | — |
| `overgaard2008` | review | Overgaard CB, Džavík V Inotropes and vasopressors: review of physiology and clinical use in cardiovascular disease. Circulation 2008;118(10):1047-56. | [18765387](https://pubmed.ncbi.nlm.nih.gov/18765387/) | [10.1161/CIRCULATIONAHA.107.728840](https://doi.org/10.1161/CIRCULATIONAHA.107.728840) | — |
| `jentzer2021` | review | Jentzer JC, Hollenberg SM Vasopressor and inotrope therapy in cardiac critical care. J Intensive Care Med 2021;36(8):843-856. | [32281470](https://pubmed.ncbi.nlm.nih.gov/32281470/) | [10.1177/0885066620917630](https://doi.org/10.1177/0885066620917630) | — |
| `berlin2015` | review | Berlin DA, Bakker J Starling curves and central venous pressure. Crit Care 2015;19(1):55. | [25880040](https://pubmed.ncbi.nlm.nih.gov/25880040/) | [10.1186/s13054-015-0776-1](https://doi.org/10.1186/s13054-015-0776-1) | — |
| `dunser2009` | physiology | Dünser MW, Takala J, Ulmer H, et al. Arterial blood pressure during early sepsis and outcome. Intensive Care Med 2009;35(7):1225-33. | [19189077](https://pubmed.ncbi.nlm.nih.gov/19189077/) | [10.1007/s00134-009-1427-2](https://doi.org/10.1007/s00134-009-1427-2) | — |
| `serpaneto2012` | meta-analysis | Serpa Neto A, Nassar AP, Cardoso SO, et al. Vasopressin and terlipressin in adult vasodilatory shock: a systematic review and meta-analysis of nine randomized controlled trials. Crit Care 2012;16(4):R154. | [22889256](https://pubmed.ncbi.nlm.nih.gov/22889256/) | [10.1186/cc11469](https://doi.org/10.1186/cc11469) | — |
| `vincent2013` | review | Vincent JL, De Backer D. Circulatory shock. N Engl J Med 2013;369(18):1726-34. | [24171518](https://pubmed.ncbi.nlm.nih.gov/24171518/) | [10.1056/NEJMra1208943](https://doi.org/10.1056/NEJMra1208943) | — |
| `cecconi2014` | guideline | Cecconi M, De Backer D, Antonelli M, et al. Consensus on circulatory shock and hemodynamic monitoring. Task force of the European Society of Intensive Care Medicine. Intensive Care Med 2014;40(12):1795-815. | [25392034](https://pubmed.ncbi.nlm.nih.gov/25392034/) | [10.1007/s00134-014-3525-z](https://doi.org/10.1007/s00134-014-3525-z) | — |
| `burkhoff2005` | physiology | Burkhoff D, Mirsky I, Suga H. Assessment of systolic and diastolic ventricular properties via pressure-volume analysis: a guide for clinical, translational, and basic researchers. Am J Physiol Heart Circ Physiol 2005;289(2):H501-12. | [16014610](https://pubmed.ncbi.nlm.nih.gov/16014610/) | [10.1152/ajpheart.00138.2005](https://doi.org/10.1152/ajpheart.00138.2005) | — |
| `vanmerrienboer2010` | review | van Merriënboer JJ, Sweller J. Cognitive load theory in health professional education: design principles and strategies. Med Educ 2010;44(1):85-93. | [20078759](https://pubmed.ncbi.nlm.nih.gov/20078759/) | [10.1111/j.1365-2923.2009.03498.x](https://doi.org/10.1111/j.1365-2923.2009.03498.x) | — |
| `young2014` | review | Young JQ, Van Merrienboer J, Durning S, Ten Cate O. Cognitive Load Theory: implications for medical education: AMEE Guide No. 86. Med Teach 2014;36(5):371-84. | [24593808](https://pubmed.ncbi.nlm.nih.gov/24593808/) | [10.3109/0142159X.2014.889290](https://doi.org/10.3109/0142159X.2014.889290) | — |

## 2. Drugs: dose–response, dosing conventions and concentrations

### Norepinephrine (noradrenaline)

| Receptor | Emax | EC50 (mcg/kg/min) | Hill |
| --- | --- | --- | --- |
| α₁ | 1 | 0.3 | 1.2 |
| α₂ | 0.6 | 0.6 | 1.2 |
| β₁ | 0.7 | 0.5 | 1.2 |
| β₂ | 0.08 | 1.2 | 1.2 |

- Engine dose unit: mcg/kg/min. Range 0–2, step 0.01, typical start 0.05.
- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.
- Concentrations offered: 16 mcg/mL (4 mg in 250 mL); 32 mcg/mL (8 mg in 250 mL); 64 mcg/mL (16 mg in 250 mL); 128 mcg/mL (32 mg in 250 mL). All configurable; no institution’s standard concentration is presented as universal.
- Pharmacokinetics: plasma time constant 1.6 min, effect-site ke0 1.2/min, renal clearance fraction 0. Cleared in minutes by reuptake and by COMT and MAO, so a change of rate takes effect within a few minutes and washes out just as quickly.

### Epinephrine (adrenaline)

| Receptor | Emax | EC50 (mcg/kg/min) | Hill |
| --- | --- | --- | --- |
| α₁ | 1 | 0.25 | 1.3 |
| α₂ | 0.7 | 0.4 | 1.3 |
| β₁ | 1 | 0.04 | 1.2 |
| β₂ | 1 | 0.05 | 1.2 |

- Engine dose unit: mcg/kg/min. Range 0–1, step 0.01, typical start 0.03.
- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.
- Concentrations offered: 16 mcg/mL (4 mg in 250 mL); 32 mcg/mL (8 mg in 250 mL); 64 mcg/mL (16 mg in 250 mL). All configurable; no institution’s standard concentration is presented as universal.
- Pharmacokinetics: plasma time constant 1.5 min, effect-site ke0 1.3/min, renal clearance fraction 0. Like norepinephrine, cleared within minutes by reuptake, COMT and MAO.

### Dobutamine

| Receptor | Emax | EC50 (mcg/kg/min) | Hill |
| --- | --- | --- | --- |
| α₁ | 0.3 | 18 | 1.2 |
| β₁ | 1 | 7 | 1.2 |
| β₂ | 0.45 | 12 | 1.2 |

- Engine dose unit: mcg/kg/min. Range 0–20, step 0.5, typical start 2.5.
- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.
- Concentrations offered: 1000 mcg/mL (250 mg in 250 mL); 2000 mcg/mL (500 mg in 250 mL); 4000 mcg/mL (1 g in 250 mL). All configurable; no institution’s standard concentration is presented as universal.
- Pharmacokinetics: plasma time constant 2.9 min, effect-site ke0 0.9/min, renal clearance fraction 0. Half-life of about two minutes; cleared by COMT and conjugation, so the effect follows the rate within minutes.

### Milrinone

| Receptor | Emax | EC50 (mcg/kg/min) | Hill |
| --- | --- | --- | --- |
| PDE-3 | 1 | 0.35 | 1.4 |

- Engine dose unit: mcg/kg/min. Range 0–0.75, step 0.0125, typical start 0.25.
- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.
- Concentrations offered: 200 mcg/mL (20 mg in 100 mL); 100 mcg/mL (10 mg in 100 mL); 400 mcg/mL (40 mg in 100 mL). All configurable; no institution’s standard concentration is presented as universal.
- Pharmacokinetics: plasma time constant 110 min, effect-site ke0 0.6/min, renal clearance fraction 0.85. Eliminated largely unchanged by the kidney. Without a loading dose it takes hours to reach a steady state, and in renal dysfunction its effects persist long after the infusion is stopped. SIMPLIFICATION: renal function scales the time constant in both directions here, so a poor clearance makes the drug slow to arrive and very slow to leave, but it does not raise the steady-state level a given infusion rate reaches. Real accumulation does raise the concentration (Woolfrey 1995; Cox 2013); this model carries the kinetics of it and not the magnitude.
- Loading dose: 50 mcg/kg over 10 min. A 50 mcg/kg load over 10 minutes brings the effect on within the hour instead of over several hours, at the cost of a sharper fall in blood pressure.

### Vasopressin (argipressin, antidiuretic hormone)

| Receptor | Emax | EC50 (units/min) | Hill |
| --- | --- | --- | --- |
| V₁ₐ | 1 | 0.03 | 1.4 |

- Engine dose unit: units/min. Range 0–0.04, step 0.00166667, typical start 0.03.
- Ceiling: Ceiling of 2.4 units/h set at the instruction of this project’s clinical author. It has not yet been matched to a named monograph or order set, so it is the project’s teaching ceiling rather than any institution’s policy. VASST titrated to 0.03 units/min (1.8 units/h) and VANISH to 0.06 units/min (3.6 units/h); both are described in the evidence section.
- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.
- Concentrations offered: 0.4 units/mL (20 units in 50 mL); 1 unit/mL (20 units in 20 mL); 0.2 units/mL (20 units in 100 mL). All configurable; no institution’s standard concentration is presented as universal.
- Pharmacokinetics: plasma time constant 20 min, effect-site ke0 0.35/min, renal clearance fraction 0.3. Half-life of the order of 10–20 minutes, so it takes longer to take effect and longer to wash out than the catecholamines. It is given at a fixed dose rather than titrated in most protocols.

### Phenylephrine

| Receptor | Emax | EC50 (mcg/min) | Hill |
| --- | --- | --- | --- |
| α₁ | 1 | 120 | 1.3 |
| α₂ | 0.15 | 350 | 1.3 |

- Engine dose unit: mcg/min. Range 0–400, step 5, typical start 30.
- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.
- Concentrations offered: 100 mcg/mL (10 mg in 100 mL); 200 mcg/mL (20 mg in 100 mL); 40 mcg/mL (10 mg in 250 mL). All configurable; no institution’s standard concentration is presented as universal.
- Pharmacokinetics: plasma time constant 4 min, effect-site ke0 1.4/min, renal clearance fraction 0.2. Not a catecholamine: it is not a substrate for COMT, so it lasts somewhat longer than norepinephrine, but an infusion still reaches a steady state within about ten minutes.

## 3. Receptor coupling: what occupying a receptor does

A drug in this model writes no haemodynamic value. It produces receptor occupancy, and occupancy acts only on the properties below, which are the same properties the physiology laboratory exposes as sliders. The gains are the whole of that link: a gain of 1.4 means full occupancy of that receptor multiplies the property by about 2.4, and a negative gain opposes it. They are **assumptions** — chosen so that each drug reproduces the direction and the rough size of effect that human studies describe — and the notes say what each was chosen against and where it is uncertain.

| Property | α₁ | α₂ | β₁ | β₂ | V₁ₐ | PDE-3 |
| --- | --- | --- | --- | --- | --- | --- |
| Arteriolar tone (`arterialTone`) | 1.4 | 0.45 | — | -0.5 | 1.5 | -0.55 |
| Venous tone (`venousTone`) | 1 | 0.3 | — | -0.18 | 0.6 | -0.28 |
| Contractility (Ees) (`contractility`) | — | — | 1.9 | — | — | 1.6 |
| Heart rate (`chronotropy`) | — | — | 0.42 | 0.12 | — | 0.15 |
| Relaxation (lusitropy) (`lusitropy`) | — | — | 0.3 | — | — | 0.55 |
| Coronary arteriolar tone (`coronaryTone`) | 0.35 | — | — | — | — | — |
| Pulmonary arteriolar tone (`pulmonaryTone`) | 1.3 | 0.2 | — | -0.4 | — | -0.9 |

**Arteriolar tone** (`arterialTone`) — α₁ and V₁ₐ contract arteriolar smooth muscle, β₂ and PDE-3 inhibition relax it. V₁ₐ is given a slightly larger gain than α₁ because vasopressin raises resistance without any opposing β effect. The β₂ gain was questioned in version 2 because dobutamine, with these gains and its own receptor profile, is a net direct vasoconstrictor: at 20 mcg/kg/min it occupies about 16 per cent of α₁ and 29 per cent of β₂, which with the baroreflex switched off raises arteriolar tone by about 8 per cent. That turns out to be right rather than wrong. Shebuski 1987 showed β-blockade makes racemic dobutamine a stronger vasoconstrictor, so the α₁ limb is real and is normally masked; Chamberlain 1980 found no alteration in systemic vascular resistance on dobutamine up to 10 mcg/kg/min in people, and Magnani 1977 found blood pressure not significantly changed while cardiac output rose at every dose. A drug whose measured effect on resistance is nil is not well represented by a large dilatory gain. The gain was therefore left alone and the pages that had called the behaviour a modelling defect were corrected instead.

**Venous tone** (`venousTone`) — Venoconstriction shifts blood from the unstressed to the stressed compartment, raising mean systemic filling pressure and venous return. This is how norepinephrine increases preload (Persichini 2012; Monnet 2011). The β₂ and PDE-3 venodilatory gains were halved in version 2: at their previous values the venodilatation stripped preload as fast as the added contractility ejected it, so dobutamine raised stroke volume by about one millilitre across a fourfold dose range, where Beregovich 1975 put 10 mcg/kg/min at a 73% rise in cardiac output with a 45% rise in stroke volume. Venodilatation by these agents is real and both still lower filling pressures; the magnitude relative to their inotropy was wrong.

**Contractility (Ees)** (`contractility`) — Calibrated in version 2 against the published human dose-response to dobutamine at 10 mcg/kg/min, which the previous gain of 1.0 could not produce once the venodilatory limb was taking preload away. Beregovich 1975 titrated 14 patients in chronic cardiac failure through 2.5, 5 and 10 mcg/kg/min and found cardiac output rising from 3.7 to 6.4 L/min (73%) and stroke volume from 44 to 64 mL, with the wedge and central venous pressures falling. Silke 1987 gave the equivalent of 13 mcg/kg/min to patients in left ventricular failure after infarction and found cardiac index up by 0.7 L/min/m² (25%) at an unchanged wedge. At this gain the model raises cardiac index by 25% in the healthy adult and 76% in the cardiogenic-shock patient, which is the top of that published spread rather than the middle of it. The PDE-3 gain keeps milrinone a little below dobutamine as an inotrope while its vasodilatation is stronger, which is what makes it an inodilator. β₁ raises contractility through Gs–adenylyl cyclase–cAMP; PDE-3 inhibition raises the same cAMP by preventing its breakdown, which is why milrinone works in a β-blocked or desensitised heart.

**Heart rate** (`chronotropy`) — Direct effect on the sinus node, before the baroreflex. A drug that raises blood pressure can therefore slow the heart overall even while stimulating β₁.

**Relaxation (lusitropy)** (`lusitropy`) — Faster calcium reuptake into the sarcoplasmic reticulum lowers the filling pressure needed for a given end-diastolic volume. PDE-3 inhibition is the stronger lusitrope.

**Coronary arteriolar tone** (`coronaryTone`) — The coronary bed has α₁ receptors of its own, and until version 2 this model did not: coronary supply was the driving pressure alone, as though a drug that raised the diastolic pressure delivered all of that gain to the myocardium. It does not. Dodd-o and Gwirtz blocked α₁ receptors inside the circumflex artery of exercising dogs and found 15 ± 7, 24 ± 9 and 35 ± 10 per cent greater coronary flow at the three hardest workloads, with the extra flow producing significant rises in both regional and global left ventricular contractile function — the constrictor tone was limiting the muscle. The gain here is 0.35, so full α₁ occupancy raises coronary resistance by about a third, which is the top of that range; Heusch reviews the mechanism. α₂ is left at zero deliberately: Bache and colleagues compared prazosin against phentolamine during exercise and found a modest α₁ role but failed to document any additional postsynaptic α₂ coronary vasoconstriction. Two honest limits. Only drugs generate receptor occupancy in this model, so the endogenous sympathetic tone that Dodd-o was blocking has no representation here and the limb fires only when an α₁ agonist is running; and the coronary bed is still a resistance and a driving pressure, not a flow.

**Pulmonary arteriolar tone** (`pulmonaryTone`) — Moved in version 2 to match the study the previous numbers cited. Currigan et al. (Anesthesiology 2014;121:930-6) found that norepinephrine and phenylephrine constrict human pulmonary and radial arteries with SIMILAR potency, and that vasopressin had no significant effect on pulmonary artery. The model previously gave α₁ half its systemic pulmonary gain, where the paper says similar, and gave V₁ₐ a pulmonary gain at all, where the paper says none. α₁ is now close to its systemic gain and V₁ₐ is zero. PDE-3 inhibition remains a relatively strong pulmonary vasodilator, which is why milrinone is reached for in right ventricular failure. The consequence is that vasopressin raises systemic pressure in right ventricular failure without raising the load the right ventricle is failing against, and norepinephrine does not — which is the teaching point this coupling exists for.

## 4. Physiological constants

All 85 of them, exactly as the `What the model assumes` panel in the application lists them.

### Circulation

Compliances, resistances, elastances, and the pulmonary circulation.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `systemicCompliance` | 110 | mL/mmHg | measured | Total systemic (mostly venous) compliance in an adult, of the order of 1.5–2 mL/mmHg per kg. Magder 2016. |
| `pulmonaryCompliance` | 20 | mL/mmHg | derived | Compliance of the pulmonary vascular bed, set so that a wedge pressure of about 8 mmHg holds a normal pulmonary blood volume. |
| `pulmonaryKneePressure` | 18 | mmHg | assumption | Left atrial pressure above which the pulmonary vascular bed stops behaving linearly. Below it the compartment takes volume at pulmonaryCompliance; above it compliance falls, so each further millilitre costs more pressure. Calibrated so that the wedge pressures the model reaches on high-dose vasoconstriction stay inside the range seen clinically instead of climbing past 40 mmHg. |
| `pulmonaryStiffK` | 0.02 | per mL | assumption | Exponent of the stiffening limb above the knee. Chosen with pulmonaryKneePressure so that the healthy adult on 1 mcg/kg/min of norepinephrine reaches a congested but survivable wedge pressure rather than an impossible one. |
| `filtrationThreshold` | 18 | mmHg | assumption | Left atrial pressure above which net filtration out of the pulmonary capillaries exceeds the normal lymphatic return, of the order of 18–20 mmHg at a normal plasma oncotic pressure. That range is the one conventionally taught and this laboratory has not traced it to a measurement it can read, so take it as convention rather than as checked. The threshold falls when the capillary membrane leaks, and this model has no permeability term at all: the barrier is as tight in the septic patient as in the healthy one, which is the most consequential omission in this limb and is set out for the reader in the limitations list rather than left in a comment. |
| `filtrationCoefficient` | 1.6 | mL/min per mmHg | assumption | Net filtration per mmHg of filling pressure above the threshold. Calibrated so that a sustained wedge pressure in the high twenties floods the lung over tens of minutes rather than seconds or hours. |
| `lymphMaxFlow` | 8 | mL/min | measured | Ceiling on pulmonary lymphatic clearance. Lung lymph flow is a fraction of a millilitre a minute at rest and rises several-fold when the lung is stressed: Brigham and colleagues measured it running at five times baseline for hours in endotoxaemic sheep, and did so with the pulmonary artery and left atrial pressures unchanged, which is also the clearest demonstration that permeability and pressure are separate routes to a wet lung. Brigham 1979. The ceiling of 8 mL/min is not their figure, nor anyone’s that this laboratory has read: it is the value at which the modelled lymphatics stop keeping pace, chosen with the filtration coefficient beside it. The note here used to say this ceiling is why acute oedema happens at pressures a chronically congested patient tolerates. It is not: there is one ceiling and one threshold for every patient in this model, and no representation of the weeks of adaptation that separate the two, so that contrast is real physiology the engine does not reproduce. |
| `lymphRate` | 0.03 | per min | assumption | First-order clearance of accumulated lung water by the lymphatics, below the ceiling above. Gives a clearance half-time of the order of twenty minutes once the filling pressure is brought down. |
| `shuntHalfWater` | 320 | mL | assumption | Extravascular lung water at which the model produces half of its maximum shunt. Calibrated so that the wedge pressures reached in cardiogenic shock desaturate the patient visibly without the model being able to claim a precise relationship between lung water and shunt fraction, which is not established. |
| `maxShunt` | 0.45 | fraction of pulmonary blood flow | assumption | Ceiling the model puts on shunt from alveolar flooding. Real floods can do worse; the ceiling keeps the model inside the range the rest of it was calibrated over. |
| `maxRecruitableFraction` | 0.32 | fraction of unstressed volume | assumption | The most of the unstressed volume that venoconstriction can move into the stressed compartment, however hard the vessels are squeezed. The splanchnic reservoir is finite: an unbounded multiplier on unstressed volume let a pure vasoconstrictor recruit preload without limit, which is what made norepinephrine improve every column in cardiogenic shock. The ceiling is of the order of the splanchnic blood volume, several hundred millilitres in an adult, but the exact recruitable fraction in a human is not established. |
| `recruitmentScale` | 0.3 | dimensionless | assumption | How quickly venous recruitment approaches its ceiling as venous tone rises. Calibrated so that ordinary doses recruit most of what is available and escalating further adds little, which is the clinical observation behind the ceiling. |
| `resistanceToVenousReturn` | 1.4 | mmHg/(L/min) | measured | Pmsf ≈ 10 mmHg and Pra ≈ 3 mmHg at a cardiac output of 5 L/min give (10 − 3)/5 ≈ 1.4. Guyton 1955; Magder 2016. |
| `unstressedFraction` | 0.72 | fraction of blood volume | measured | About 70% of the blood volume is unstressed at rest, so only ~30% generates mean systemic filling pressure. This constant was read by nothing until now: circulation.ts carried its own SYSTEMIC_UNSTRESSED_FRACTION of 0.72 and used that, so the sources sheet and the model page were quoting the reader a number the engine did not consult, and an hour before I found it I had added a literature citation to it, which made a decorative number look better founded than it was. The value here is now 0.72, which is what the circulation has always run on and sits comfortably inside the conventional 70 per cent, and the engine reads it from this file, so the two cannot drift apart again. Rothe’s review of vascular capacitance is where the concept and the ways of measuring it are set out, and it is the place to start. Rothe 1983. Being exact about what that citation does and does not do: it is the standard reference for unstressed volume, and the particular figure of 70% has not been traced back to a specific measurement in it. Read the number as the one conventionally taught rather than as one this laboratory has checked. |
| `lvV0` | 10 | mL | measured | LV volume-axis intercept of the end-systolic pressure–volume relation. |
| `rvV0` | 15 | mL | assumption | RV volume-axis intercept; the RV pressure–volume relation is less well characterised than the LV. |
| `lvEdpvrP0` | 0.36 | mmHg | derived | Scale of the exponential end-diastolic pressure–volume relation. With the exponent below it puts the normal LV at about 125 mL at a filling pressure of 8 mmHg, 145 mL at 16 mmHg and 175 mL at 40 mmHg — that is, the curve flattens, so a rising filling pressure buys less and less extra volume. |
| `lvEdpvrK` | 0.0315 | per mL | derived | Exponent of the LV end-diastolic pressure–volume relation. |
| `lvV0Diastolic` | 25 | mL | derived | Unstressed diastolic LV volume (the volume at zero transmural filling pressure). |
| `rvEdpvrP0` | 0.3 | mmHg | assumption | As for the LV but a more compliant chamber. |
| `rvEdpvrK` | 0.025 | per mL | assumption | As for the LV but a more compliant chamber. |
| `rvV0Diastolic` | 30 | mL | assumption | Unstressed diastolic RV volume. |
| `fillingTimeConstant` | 0.16 | s | derived | Time constant of ventricular filling; sets the heart rate above which short diastole limits end-diastolic volume. |
| `pulmonaryUnstressedMl` | 150 | mL | assumption | Unstressed pulmonary blood volume: the part of the pulmonary compartment that generates no pressure. It was a bare 150 in circulation.ts with a trailing comment, which is a haemodynamic value written into the engine, and the one rule this model is built on says there are not supposed to be any of those. It is fixed, so the pulmonary bed does not recruit or derecruit the way the systemic veins do, and it is not scaled by body size. |
| `arterialComplianceToneFloor` | 0.55 | fraction | assumption | How much of arterial compliance is insensitive to vasoconstrictor tone. The rest, 1 minus this, scales with tone, so the denominator of the compliance term is this plus that times the tone, and total arterial compliance falls as the tree is constricted - which is why the same stroke volume gives a wider pulse pressure at a high resistance. The two shares used to be written as 0.55 and 0.45 side by side in circulation.ts, with nothing holding them to a sum of one. That sum is not cosmetic: it is what makes a patient at normal tone see exactly the reference compliance documented above, so changing one number without the other would quietly move every patient’s pulse pressure. The second share is now derived from this one rather than stated, so the pair cannot be broken apart, and a test pins the identity at normal tone. The split itself is a fit with no source. |
| `windkesselReservoir` | 0.55 | fraction | assumption | Shape term in the two-element Windkessel pulse: how much of the diastolic runoff is already accounted for when the next beat arrives. It sets how sharply pulse pressure widens as the time constant shortens. A fit, previously a bare number in the pulse-pressure line, carrying no provenance beyond reproducing the waveform the monitor has always drawn. |
| `systolicFloor` | 0.16 | seconds | assumption | Floor on systolic duration: the part that does not shorten however fast the heart goes. With the per-cycle term below this gives ts = 0.16 + 0.2 × cycle, capped at half the cycle, which is the law the engine has always used - it was simply written into circulation.ts as two bare numbers, while a documented constant called systolicFraction sat in this file putting systole at 0.35 of the cycle at 75 beats per minute and was read by nothing. At 75 the law gives 0.32 s of a 0.8 s cycle, which is 0.40, so the documented figure was both inert and wrong about the engine it claimed to describe. These two carry no provenance beyond reproducing that law: systole does shorten far less than diastole as rate rises, which is the behaviour that matters and which this shape delivers, but the coefficients themselves are a fit and are labelled as one. |
| `systolicPerCycle` | 0.2 | fraction of cycle length | assumption | The part of systolic duration that does scale with cycle length. See the floor above for why these two exist and what they are worth. |
| `ventricularInterdependence` | 0.55 | fractional rise in LV stiffness per 100 mL of RV dilation | assumption | The septum is shared. A distended right ventricle, within a pericardium that does not stretch acutely, shifts the septum leftwards and makes the left ventricle stiffer at any given volume. The magnitude here is an assumption; the direction is not. |
| `rvDilationThreshold` | 150 | mL | assumption | RV end-diastolic volume above which the model starts applying the septal effect. |
| `tricuspidDilationVolume` | 170 | mL | assumption | Right ventricular end-diastolic volume above which the tricuspid annulus is taken to have dilated enough for the valve to leak. Set above rvDilationThreshold so that the septal effect appears first and the regurgitation second, which is the order a dilating right ventricle gets into trouble in. The real relationship is with annular diameter and leaflet tethering, neither of which this model has. |
| `tricuspidScaleVolume` | 60 | mL | assumption | How much further the ventricle must dilate for the leak to reach half its maximum. With tricuspidMaxRegurgitation it makes a saturating curve rather than a cliff. |
| `tricuspidMaxRegurgitation` | 0.45 | fraction | assumption | The largest share of right ventricular stroke volume this model will send backwards into the right atrium. Severe functional regurgitation can exceed this; the cap keeps the solution well behaved at the extremes rather than claiming a physiological limit. |
| `arterialComplianceRef` | 1.6 | mL/mmHg | assumption | The compliance of the Windkessel element, at normal arteriolar tone. It sets pulse pressure for a given stroke volume, and falls with age and with vasoconstriction. Do not compare it with a bedside estimate of total arterial compliance without reading the next sentence, which is why the label was taken off it. The usual bedside estimate is stroke volume divided by pulse pressure, which Chemla and colleagues validated against the area method in 31 catheterised adults and found to agree almost exactly. Asked the same question, this model answers 2.5 mL/mmHg in its healthy adult, not 1.6, and the factor drifts from about 1.4 to 1.9 as arteriolar tone rises. The direction is right and expected: some of the stroke volume runs off to the periphery during ejection rather than being stored, so the pulse is smaller than stroke volume over compliance and the ratio overestimates the element. The size of the gap, and its drift, belong to the reservoir term in the pulse rather than to anything measured. Two different quantities with one name, and only one of them is this constant. Chemla 1998. |

### Reflexes

Gains and time constants of the baroreflex arc.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `errorScale` | 30 | mmHg | assumption | The deviation from the set point that saturates the reflex. |
| `setpointMap` | 85 | mmHg | assumption | Operating point of the arterial baroreflex in this model. |
| `tau` | 12 | s | measured | Time constant of the heart-rate limb of the baroreflex: seconds, not minutes. |
| `hrGain` | 0.3 | fraction of intrinsic rate per unit reflex output | assumption | How much the heart rate moves for a full reflex excursion. Chosen so that a 20 mmHg fall in MAP raises the rate by roughly 15–25 beats/min at normal gain. |
| `vagalBlunting` | 3.5 | dimensionless | assumption | How much direct β stimulation blunts the reflex slowing limb. The baroreflex slows the heart through the vagus, and vagal reserve against a heart already driven hard by circulating catecholamine is small and bounded — a reflex can oppose β₁ chronotropy but it cannot beat it. Without this term the model slowed the heart as adrenaline was escalated, which is the opposite of what adrenaline does. The asymmetry is well described; this coefficient is a calibration, set so that adrenaline’s heart rate stops falling with dose while reflex bradycardia on a pure α agonist is untouched. |
| `toneGain` | 0.35 | fraction of arterial tone per unit reflex output | assumption | Reflex change in arteriolar tone. |
| `venousGain` | 0.2 | fraction of venous tone per unit reflex output | assumption | Reflex venoconstriction, which recruits unstressed volume. |

### Myocardium

Contractility, and myocardial oxygen supply against demand.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `lvSupplyDemandRef` | 4.72 | mmHg·s per (beats·mmHg/min ÷ 1000) | derived | Left ventricular supply/demand ratio of the resting healthy adult in this model, measured from it: diastolic pressure minus left atrial pressure, times the diastolic fraction of the cycle, divided by the rate–pressure product in thousands. A test asserts the healthy adult still sits at 1.0 of this reference, so if the circulation is recalibrated this number must move with it. |
| `rvSupplyDemandRef` | 6.38 | mmHg per (beats·mmHg/min ÷ 1000) | derived | The same ratio for the right ventricle, which is perfused throughout the cycle while its pressures are low: mean arterial pressure minus right atrial pressure, over the rate–pressure product of the pulmonary circulation. Measured from the resting healthy adult in this model. |
| `referenceLvEdv` | 130 | mL | derived | End-diastolic volume of the resting healthy adult in this model, measured from it. It is the volume at which the wall-stress term in myocardial demand equals 1, so that the reference ratios above are unchanged by that term. If the circulation is recalibrated this number must move with it, and a test asserts the healthy adult still sits at it. |
| `coronaryReserve` | 0.5 | fraction of the resting supply/demand ratio | assumption | How far below the healthy adult’s resting supply/demand ratio a ventricle goes before contractility suffers. Coronary flow reserve is several-fold in a normal bed, so a heart working harder than at rest is not thereby ischaemic; autoregulation covers it until the reserve is spent. The value was chosen by measurement, not by argument: at 0.65 the untreated cardiogenic patient spiralled to a mean pressure of 40 mmHg with no drug given, because the derating lowers the diastolic pressure that supplies the derating. At 0.5 the loop is a guard rail rather than a routine influence — it fires in profound hypotension and in the right ventricle, and it is inert in the scenarios at their own baselines, which were calibrated without it. Read that as a limitation of the loop, not as a claim that the ratio matters only below half. |
| `ischaemicExponent` | 0.6 | dimensionless | assumption | How steeply contractility falls as the supply/demand ratio drops below the reference. The existence of the relationship is not in doubt; its steepness in a given patient is not established, and this exponent is a calibration. |
| `ischaemicFloor` | 0.45 | fraction of baseline contractility | assumption | The most contractility this model will take away from a ventricle through demand ischaemia. A floor keeps the model inside the range it was calibrated over; a real ischaemic arrest has no floor. |
| `perfusionTau` | 90 | s | assumption | Time constant over which contractility follows a change in myocardial oxygen balance. Demand ischaemia and its recovery take minutes, not seconds; stunning takes far longer than this model represents. |

### Metabolism

Oxygen delivery, extraction, and lactate.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `hbO2Capacity` | 1.34 | mL O₂ per g Hb | measured | Oxygen carried by fully saturated haemoglobin, Hüfner’s constant. Arterial content in this model is this and nothing else: dissolved oxygen is not represented, which costs about 1.5% of content at a normal arterial oxygen tension and more on high inspired oxygen. There is no arterial oxygen tension in the model to compute it from, and inventing one to add a 1.5% term would be a worse kind of wrong. A constant for it used to sit here unused, which made the sources sheet claim the model did something it did not. The label is earned in direction rather than in the digit: 1.39 is the figure the molecular weight predicts, and the measured factor is reliably below it. Shimizu and colleagues determined it in 31 human, 16 canine and 2 murine blood samples and found both measured and corrected values lower than 1.39, which they put down to inactive haemoglobins they could not identify; Dijkhuizen and colleagues redetermined it in human blood for the same reason. Neither paper is the source of 1.34 specifically, which is the conventional clinical rounding of that measured shortfall. Shimizu 1986; Dijkhuizen 1977. |
| `maxExtraction` | 0.75 | fraction of delivered oxygen | measured | The highest oxygen extraction ratio the whole body can reach, used here to stop mixed venous saturation from falling below the roughly 20–25% seen in the worst low-output states. This one is genuinely measured: Ronco and colleagues found a maximal extraction ratio of 0.74 in septic and 0.80 in non-septic patients as oxygen delivery was withdrawn, so 0.75 sits inside what they report. Ronco 1993. Lactate production is driven by the critical oxygen delivery index below, not by this ceiling. |
| `lactatePerO2Debt` | 4 | mmol per 100 mL O₂ debt | assumption | Conversion from oxygen debt to lactate production, set so that the degrees of hypoperfusion the model produces give the lactate concentrations seen clinically. Anaerobic glycolysis yields about one lactate per ATP against roughly six ATP per oxygen aerobically, so the order of magnitude is right, but real lactate kinetics in shock are not this simple — clearance falls at the same time as production rises, and adrenergic drive raises lactate without any hypoxia at all. |
| `lactateClearanceRate` | 0.06 | per min | derived | First-order clearance giving a half-life of the order of 10–20 minutes with normal liver and kidney function. The half-life is the quantity with a basis; this rate is what produces it, so it is a derivation and was relabelled from measured once the audit asked which measurement. Tested rather than asserted: loading the patient and stopping production clears half the excess over baseline in about eleven and a half minutes, which is the fast end of that range. The patient’s own clearance parameter scales this; it is not computed from the creatinine clearance, and nothing here claims the liver and kidney in the phrase are modelled separately. |
| `lactateBaseline` | 1 | mmol/L | measured | Normal arterial lactate. |
| `criticalDo2Index` | 330 | mL/min/m² | assumption | Oxygen delivery index below which consumption becomes supply-dependent. 300–350 mL/min/m² is the figure usually taught, and it comes from pooled group data. Ronco and colleagues measured it in individual patients as life support was withdrawn and found it much lower — 3.8 mL/min/kg in septic and 4.5 in non-septic patients, which for an 80 kg adult is nearer 170 mL/min/m² — and concluded in terms that the pooled figure is too high. They also found sepsis does not move it. This model keeps 330 because it was calibrated jointly with the lactate yield below, so that the degrees of hypoperfusion the scenarios produce give lactates that look like the ones at the bedside; moving one without the other would break that. Treat the pair as one calibration rather than as two measurements, and note that a model whose threshold is twice the measured one will call tissue supply-dependent earlier than a patient would be. Ronco 1993. The threshold is not sharp in any case: it differs between organs and between patients, and splanchnic beds become hypoperfused before the whole body does. |
| `lactatePerDo2Deficit` | 0.04 | mmol/min per mL/min of deficit | assumption | Lactate produced per millilitre per minute of oxygen delivery below the critical threshold, set so that the degrees of hypoperfusion the model produces give the lactate concentrations seen clinically. The number is a calibration, not a measurement. |
| `regionalCriticalDo2Index` | 500 | mL/min/m² | assumption | Oxygen delivery index below which the model treats regional beds — splanchnic first — as hypoperfused, even though whole-body delivery is still above the critical threshold. Splanchnic perfusion fails before global perfusion does, so a patient with an adequate cardiac index can still be making lactate in the gut. The existence of that gap is well described; the value here is a calibration, chosen so that the healthy adult sits at the threshold and a resuscitated septic patient moves visibly below their starting point. Version 2 added this because the patient’s own illness-driven lactate production was a fixed input: a septic patient’s lactate did not move however well they were resuscitated, which is the opposite of the lesson lactate clearance is used to teach. |
| `regionalLactateFloor` | 0.35 | fraction of the patient’s own production | assumption | The share of illness-driven lactate production that perfusion cannot fix: cytopathic and inflammatory production, and impaired clearance. Keeping it separate is the point — a learner should be able to see that resuscitation takes some of the lactate away and not all of it. |
| `referenceCreatinineClearance` | 100 | mL/min | assumption | The creatinine clearance against which renal drug elimination is scaled: a normal adult. A patient at half of it eliminates the renally cleared fraction half as fast. Written as a constant in version 2; it was previously a literal inside an expression that looked like a calculation and was not. It was also labelled as measured until an audit asked which measurement, and there is none to point at: it appears exactly once in the engine, as the numerator of a ratio against the patient’s own clearance, so what it really fixes is the meaning of the patient parameter rather than any quantity in a person. Published normal ranges sit somewhere around 90 to 140 mL/min and 100 is a round number inside that, but a different round number with the patients re-expressed against it would give the same model. The label now says so. |
| `maxHeartRate` | 170 | beats/min | assumption | Ceiling the model puts on sinus rate, to keep it inside the range the rest of the model was calibrated over. |

### Fluid, blood and diuretic

What a bag of crystalloid, a unit of red cells and a dose of furosemide do.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `crystalloidRetention` | 0.25 | fraction | assumption | The share of an infused balanced crystalloid still inside the vessels once it has finished redistributing. Volume-kinetic studies in healthy volunteers put it at roughly a fifth to a quarter, and it is higher during hypovolaemia and lower under anaesthesia; this model uses one number for every patient and every state, which is the main simplification here. Exposed as an assumption because the spread between studies is wide. |
| `crystalloidTau` | 30 | min | assumption | Time constant of that redistribution. Chosen so that most of the transient rise in filling pressure after a 500 mL bolus has gone within about an hour, which is what makes repeated boluses in the septic case give less and less each time. |
| `redCellFraction` | 0.6 | fraction | measured | Haematocrit of a unit of packed red cells, usually quoted between 0.55 and 0.65 depending on the additive solution. The rest of the bag is volume like any other. |
| `unitVolumeMl` | 300 | mL | measured | Volume of one adult unit of packed red cells, commonly 280–340 mL with an additive solution. |
| `haematocritPerHb` | 0.003 | fraction per g/L | assumption | The rule of three: haematocrit is about three times the haemoglobin in g/dL, which is 0.003 per g/L in the units this model uses. Used only to turn the patient's starting haemoglobin into a starting red cell volume, so that dilution by crystalloid and correction by transfusion can be computed as a ratio. It is an approximation and it breaks at the extremes. |
| `diureticPeakMlPerMin` | 10 | mL/min | assumption | Peak urine flow produced by a 40 mg intravenous dose of a loop diuretic in a patient who responds to it and whose kidney is perfused. Picked so that the hour after the dose yields something of the order of half a litre to a litre, which is the range a ward would expect. Real responses vary enormously with renal function, previous exposure and salt balance, and none of that is modelled. |
| `diureticOnsetTau` | 6 | min | assumption | Rise time of the effect after an intravenous dose. With diureticDecayTau it makes a difference-of-exponentials curve that peaks around twenty to thirty minutes, which is where an intravenous loop diuretic is usually said to peak. |
| `diureticDecayTau` | 60 | min | assumption | Fall of the effect, giving an action that is largely over in about two to three hours. |
| `diureticReferenceDoseMg` | 40 | mg | assumption | The dose that produces the peak flow above. Larger doses do more, but with diminishing returns, so the dose enters through a saturating function rather than proportionally. |
| `renalPerfusionFloor` | 50 | mmHg | assumption | Renal perfusion pressure, mean arterial minus central venous, below which this model gives no diuresis whatever the dose. It stands in for the loss of filtration when the kidney is not perfused, and it is the reason a diuretic does nothing to the congested patient in cardiogenic shock until the pressure is dealt with. A real kidney autoregulates down to around this pressure and the threshold moves with chronic hypertension, which is not modelled. |
| `renalPerfusionRef` | 75 | mmHg | assumption | Renal perfusion pressure at which the diuretic achieves its full effect. Between this and renalPerfusionFloor the response is scaled linearly. |

### Consequence events

The thresholds at which a titration starts to cost something.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `ectopyIndex` | 1.4 | index | assumption | Arrhythmia index at which ventricular ectopy appears. Dobutamine at the upper end of its range and adrenaline at a moderate dose both reach it; noradrenaline at any dose in this model does not, which is the comparison it exists to make. |
| `fibrillationIndex` | 2.1 | index | assumption | Arrhythmia index at which the model converts the patient to atrial fibrillation. Set just above where dobutamine at the top of its range reaches in an already tachycardic patient, and below where adrenaline reaches at moderate doses in the same patient, so that the two drugs separate. |
| `fibrillationHoldMin` | 10 | min | assumption | How long the index must stay above the threshold before the rhythm changes. Long enough that a momentary excursion during a dose change converts nobody, and that a learner who notices the ectopy and backs off still has time. |
| `atrialShareNormal` | 0.26 | fraction of ventricular filling | measured | Share of ventricular filling supplied by atrial contraction, and so lost when it stops, in a ventricle of normal stiffness. Prioli and colleagues built left atrial volume curves from Doppler and two-dimensional echocardiography and put the atrial pump at 26% of ventricular filling volume in normal subjects. Prioli 1998. The model applies the same share to both ventricles, scaled by left ventricular stiffness only, and does not make the rate irregular, which is the other half of what atrial fibrillation costs. |
| `atrialShareStiff` | 0.38 | fraction of ventricular filling | measured | The same share in a ventricle that fills badly. Prioli found 38% in patients with an impaired-relaxation filling pattern: the stiffer the ventricle, the more of its filling the atrium is doing, which is why losing the atrium hurts these patients most. Prioli 1998. In their restrictive group it fell back to 19%, below even the normal subjects, because an atrium facing a ventricle that will not fill runs out of preload reserve as well. The model does not reproduce that reversal; it holds this value as a ceiling instead, which is the conservative half of the finding, and a patient stiff enough to be past the turn is one this model will treat too kindly rather than too harshly. |
| `atrialShareStiffnessRef` | 2 | × normal left ventricular stiffness | assumption | The stiffness at which the share above is reached, after which it is held. Prioli grouped patients by filling pattern on echocardiography, not by a stiffness multiplier, so there is no measured value to put here: mapping "impaired relaxation" onto twice-normal stiffness is this laboratory’s reading and nothing stronger. The two shares it interpolates between are measured; where along the stiffness axis the second one lands is not. |
| `ectopyClearFraction` | 0.85 | fraction | assumption | Hysteresis on the ectopy threshold: the index must fall to this share of it before the ectopy is called settled. Without it an index sitting on the threshold would flicker. |
| `digitalIndex` | 3 | index | assumption | Ischaemia index at which digital ischaemia becomes apparent. The index is cumulative vasoconstrictor exposure as well as current occupancy, so it is reached by a high dose held rather than by a high dose given. |
| `digitalHoldMin` | 10 | min | assumption | How long the index must stay above the digital threshold before the finding appears. |
| `mesentericIndex` | 6 | index | assumption | Ischaemia index at which the model declares mesenteric ischaemia. Reached in this model only by sustained high-dose pure vasoconstriction, which is the point it is making. |
| `mesentericHoldMin` | 15 | min | assumption | How long the index must stay above the mesenteric threshold before the gut is declared ischaemic. |
| `mesentericLactate` | 1.5 | mmol/min | assumption | Lactate an ischaemic gut adds to the circulation. Chosen so that the lactate rises visibly and does not come back when the vasoconstrictor is reduced, which is the difference between a risk and a consequence. |
| `mesentericRecoveryMin` | 120 | min | assumption | How long an ischaemic gut goes on producing lactate after the vasoconstriction is relieved. Long, because it is meant to outlast the session: a gut that has been ischaemic is not fixed by turning the infusion down. |

### Resistances

The baseline systemic and pulmonary resistances the normal adult is built around.

| Constant | Value | Unit | Certainty | Where it comes from |
| --- | --- | --- | --- | --- |
| `systemic` | 15 | mmHg/(L/min) | derived | A MAP of 85 mmHg, a CVP of 4 mmHg and a cardiac output of 5.4 L/min give (85 − 4)/5.4 ≈ 15, i.e. an SVR of about 1200 dyn·s·cm⁻⁵. |
| `pulmonary` | 1.6 | mmHg/(L/min) | derived | A mean pulmonary artery pressure of 15 mmHg, a wedge of 8 mmHg and a cardiac output of 5.4 L/min give about 1.3–1.9, i.e. a PVR of 100–150 dyn·s·cm⁻⁵. The note is the arithmetic, which is what makes this a derivation rather than a measurement: the measured quantities are the pressures and the output, and this resistance is the quotient of them. It was labelled measured until the audit read the note against the label. |

### The default adult

| Parameter | Value |
| --- | --- |
| `weightKg` | 80 |
| `bloodVolumeL` | 5.6 |
| `venousCapacitance` | 1 |
| `lvContractility` | 2.3 |
| `rvContractility` | 0.65 |
| `lvStiffness` | 1 |
| `arterialTone` | 1 |
| `pulmonaryTone` | 1 |
| `intrinsicHeartRate` | 72 |
| `baroreflexGain` | 1 |
| `vo2` | 250 |
| `haemoglobin` | 140 |
| `sao2` | 0.97 |
| `lactateProduction` | 0 |
| `lactateClearance` | 1 |
| `creatinineClearance` | 100 |

## 5. What has no source

Stated plainly, because a teaching tool that hides this is worse than one with gaps:

- No institutional dose ceiling has been sourced for any drug. The table in `v2/src/ui/ceilings.ts` is empty on purpose, and stays empty until the maxima are read off the monographs and order sets of a named institution and signed off by a named reviewer.
- Vasopressin’s 2.4 units/h ceiling was set on the instruction of this project’s clinical author. It is the project’s teaching ceiling, not any institution’s policy.
- The content has a named author, clinical reviewer and review date in `v2/src/content/provenance.ts`. They are still empty, so the footer says the content is not clinically reviewed.
- Receptor parameters are dose–response shapes, not measured affinities or occupancies.
- Every constant labelled `assumption` above is ours. The note says what it was chosen to achieve.
