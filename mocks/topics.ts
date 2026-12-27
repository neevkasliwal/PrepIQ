import { Topic } from "@/types";

export const TOPICS: Topic[] = [
  // ================= PHYSICS (JEE Main / Adv) =================
  // Laws of Motion & Friction (chap-lom)
  { id: "top-lom-1", chapterId: "chap-lom", name: "Newton's Second Law & Constraint Motion", importance: "HIGH" },
  { id: "top-lom-2", chapterId: "chap-lom", name: "Frictional Forces & Incline Planes", importance: "HIGH" },
  { id: "top-lom-3", chapterId: "chap-lom", name: "Banking of Roads & Circular Dynamics", importance: "MEDIUM" },

  // Work, Energy & Power (chap-wep)
  { id: "top-wep-1", chapterId: "chap-wep", name: "Work-Energy Theorem", importance: "HIGH" },
  { id: "top-wep-2", chapterId: "chap-wep", name: "Potential Energy & Equilibrium", importance: "MEDIUM" },
  { id: "top-wep-3", chapterId: "chap-wep", name: "Elastic and Inelastic Collisions", importance: "HIGH" },

  // Rotational Dynamics & COM (chap-rot)
  { id: "top-rot-1", chapterId: "chap-rot", name: "Moment of Inertia & Parallel Axis Theorem", importance: "HIGH" },
  { id: "top-rot-2", chapterId: "chap-rot", name: "Torque, Angular Momentum & Rolling Motion", importance: "HIGH" },
  { id: "top-rot-3", chapterId: "chap-rot", name: "Center of Mass & Impulse Conservation", importance: "MEDIUM" },

  // Thermodynamics & KTG (chap-thermo-phy)
  { id: "top-thermophy-1", chapterId: "chap-thermo-phy", name: "First Law of Thermodynamics & Cp/Cv", importance: "HIGH" },
  { id: "top-thermophy-2", chapterId: "chap-thermo-phy", name: "Carnot Engine & Thermodynamic Processes", importance: "HIGH" },
  { id: "top-thermophy-3", chapterId: "chap-thermo-phy", name: "Kinetic Theory of Gases & RMS Speed", importance: "MEDIUM" },

  // Electrostatics & Capacitors (chap-electro)
  { id: "top-elec-1", chapterId: "chap-electro", name: "Coulomb's Law & Electric Dipole", importance: "MEDIUM" },
  { id: "top-elec-2", chapterId: "chap-electro", name: "Gauss's Law and Flux Calculation", importance: "HIGH" },
  { id: "top-elec-3", chapterId: "chap-electro", name: "Capacitor Networks with Dielectrics", importance: "HIGH" },

  // Current Electricity (chap-curr)
  { id: "top-curr-1", chapterId: "chap-curr", name: "Ohm's Law, Drift Velocity & Resistivity", importance: "MEDIUM" },
  { id: "top-curr-2", chapterId: "chap-curr", name: "Kirchhoff's Laws & Wheatstone Bridge", importance: "HIGH" },
  { id: "top-curr-3", chapterId: "chap-curr", name: "RC Circuits, Potentiometer & Galvanometer", importance: "HIGH" },

  // Ray Optics & Optical Instruments (chap-optics)
  { id: "top-opt-1", chapterId: "chap-optics", name: "Refraction, Snell's Law & Total Internal Reflection", importance: "HIGH" },
  { id: "top-opt-2", chapterId: "chap-optics", name: "Thin Lenses, Mirrors & Lensmaker's Formula", importance: "HIGH" },
  { id: "top-opt-3", chapterId: "chap-optics", name: "Prism Deviation & Optical Instruments", importance: "MEDIUM" },

  // Modern Physics & Atoms (chap-modphy)
  { id: "top-mod-1", chapterId: "chap-modphy", name: "Photoelectric Effect & de Broglie Wavelength", importance: "HIGH" },
  { id: "top-mod-2", chapterId: "chap-modphy", name: "Bohr's Atomic Model & Hydrogen Spectrum", importance: "HIGH" },
  { id: "top-mod-3", chapterId: "chap-modphy", name: "Radioactivity, Half-Life & Binding Energy", importance: "MEDIUM" },

  // ================= CHEMISTRY (JEE Main / Adv) =================
  // Chemical Bonding & Molecular Structure (chap-chem-bond)
  { id: "top-bond-1", chapterId: "chap-chem-bond", name: "VSEPR Theory & Hybridization", importance: "HIGH" },
  { id: "top-bond-2", chapterId: "chap-chem-bond", name: "Molecular Orbital Theory (MOT) & Bond Order", importance: "HIGH" },
  { id: "top-bond-3", chapterId: "chap-chem-bond", name: "Hydrogen Bonding & Dipole Moment", importance: "MEDIUM" },

  // Chemical & Ionic Equilibrium (chap-equil)
  { id: "top-equil-1", chapterId: "chap-equil", name: "Kp, Kc & Le Chatelier's Principle", importance: "HIGH" },
  { id: "top-equil-2", chapterId: "chap-equil", name: "pH Calculations & Buffer Solutions", importance: "HIGH" },
  { id: "top-equil-3", chapterId: "chap-equil", name: "Solubility Product (Ksp) & Salt Hydrolysis", importance: "MEDIUM" },

  // Chemical Thermodynamics (chap-thermo-chem)
  { id: "top-thermochem-1", chapterId: "chap-thermo-chem", name: "Enthalpy Changes & Hess's Law", importance: "HIGH" },
  { id: "top-thermochem-2", chapterId: "chap-thermo-chem", name: "Gibbs Free Energy & Spontaneity", importance: "HIGH" },
  { id: "top-thermochem-3", chapterId: "chap-thermo-chem", name: "Entropy Changes & Reversible Expansion", importance: "MEDIUM" },

  // Coordination Compounds (chap-coord)
  { id: "top-coord-1", chapterId: "chap-coord", name: "Werner's Theory & IUPAC Nomenclature", importance: "MEDIUM" },
  { id: "top-coord-2", chapterId: "chap-coord", name: "Crystal Field Splitting (Δo, Δt) & CFSE", importance: "HIGH" },
  { id: "top-coord-3", chapterId: "chap-coord", name: "Isomerism & Magnetic Moment Calculations", importance: "HIGH" },

  // Aldehydes, Ketones & Carboxylic Acids (chap-carbonyl)
  { id: "top-carb-1", chapterId: "chap-carbonyl", name: "Nucleophilic Addition & Cannizzaro Reaction", importance: "HIGH" },
  { id: "top-carb-2", chapterId: "chap-carbonyl", name: "Aldol Condensation & Cross-Aldol", importance: "HIGH" },
  { id: "top-carb-3", chapterId: "chap-carbonyl", name: "Carboxylic Acid Acidity & Reduction Tests", importance: "MEDIUM" },

  // Electrochemistry (chap-electrochem)
  { id: "top-echem-1", chapterId: "chap-electrochem", name: "Nernst Equation & Electrode Potentials", importance: "HIGH" },
  { id: "top-echem-2", chapterId: "chap-electrochem", name: "Kohlrausch's Law & Molar Conductivity", importance: "HIGH" },
  { id: "top-echem-3", chapterId: "chap-electrochem", name: "Faraday's Laws & Electrolysis", importance: "MEDIUM" },

  // ================= MATHEMATICS (JEE Main / Adv) =================
  // Matrices & Determinants (chap-matrices)
  { id: "top-mat-1", chapterId: "chap-matrices", name: "Matrix Inverse, Adjoint & Trace Properties", importance: "HIGH" },
  { id: "top-mat-2", chapterId: "chap-matrices", name: "Determinant Properties & Expansion", importance: "HIGH" },
  { id: "top-mat-3", chapterId: "chap-matrices", name: "System of Linear Equations & Consistency", importance: "HIGH" },

  // Limits, Continuity & Differentiability (chap-limits)
  { id: "top-lim-1", chapterId: "chap-limits", name: "Standard Limits, Indeterminate Forms & L'Hopital", importance: "HIGH" },
  { id: "top-lim-2", chapterId: "chap-limits", name: "Continuity at a Point & Piecewise Functions", importance: "MEDIUM" },
  { id: "top-lim-3", chapterId: "chap-limits", name: "Differentiability, Rolle's & Mean Value Theorems", importance: "HIGH" },

  // Definite Integrals & Differential Equations (chap-defint)
  { id: "top-int-1", chapterId: "chap-defint", name: "King's Rule & Definite Integral Properties", importance: "HIGH" },
  { id: "top-int-2", chapterId: "chap-defint", name: "Leibnitz Rule for Differentiation under Integral", importance: "HIGH" },
  { id: "top-int-3", chapterId: "chap-defint", name: "Linear Differential Equations & Integrating Factor", importance: "HIGH" },

  // Vectors & 3-Dimensional Geometry (chap-vec3d)
  { id: "top-vec-1", chapterId: "chap-vec3d", name: "Dot, Cross & Scalar Triple Products", importance: "HIGH" },
  { id: "top-vec-2", chapterId: "chap-vec3d", name: "Shortest Distance Between Skew Lines", importance: "HIGH" },
  { id: "top-vec-3", chapterId: "chap-vec3d", name: "Equation of Plane & Line Intersections", importance: "HIGH" },

  // Coordinate Geometry (Circles & Conics) (chap-conics)
  { id: "top-con-1", chapterId: "chap-conics", name: "Circles, Tangents & Radical Axis", importance: "HIGH" },
  { id: "top-con-2", chapterId: "chap-conics", name: "Parabola Focal Chords & Tangents", importance: "HIGH" },
  { id: "top-con-3", chapterId: "chap-conics", name: "Ellipse & Hyperbola Eccentricity Properties", importance: "HIGH" },

  // Probability & Permutations (chap-prob)
  { id: "top-prob-1", chapterId: "chap-prob", name: "Permutations, Combinations & Derangements", importance: "HIGH" },
  { id: "top-prob-2", chapterId: "chap-prob", name: "Conditional Probability & Bayes' Theorem", importance: "HIGH" },
  { id: "top-prob-3", chapterId: "chap-prob", name: "Binomial Distribution & Variance", importance: "MEDIUM" },

  // ================= GATE CS =================
  // General Aptitude (chap-gate-ga)
  { id: "top-gate-ga-1", chapterId: "chap-gate-ga", name: "Quantitative Ratios, Percentages & Series", importance: "HIGH" },
  { id: "top-gate-ga-2", chapterId: "chap-gate-ga", name: "Logical Deduction & Spatial Reasoning", importance: "HIGH" },
  { id: "top-gate-ga-3", chapterId: "chap-gate-ga", name: "Verbal Comprehension & Grammar", importance: "MEDIUM" },

  // Trees & BSTs (chap-gate-trees)
  { id: "top-gate-tree-1", chapterId: "chap-gate-trees", name: "AVL Trees & Rotations", importance: "HIGH" },
  { id: "top-gate-tree-2", chapterId: "chap-gate-trees", name: "Binary Tree Traversals (Inorder, Preorder, Postorder)", importance: "HIGH" },
  { id: "top-gate-tree-3", chapterId: "chap-gate-trees", name: "Heaps & Priority Queue Operations", importance: "HIGH" },

  // Graphs (chap-gate-graphs)
  { id: "top-gate-graph-1", chapterId: "chap-gate-graphs", name: "BFS, DFS & Topological Sort", importance: "HIGH" },
  { id: "top-gate-graph-2", chapterId: "chap-gate-graphs", name: "Dijkstra & Bellman-Ford Shortest Paths", importance: "HIGH" },
  { id: "top-gate-graph-3", chapterId: "chap-gate-graphs", name: "Minimum Spanning Trees (Kruskal & Prim)", importance: "MEDIUM" },

  // Process Synchronization (chap-gate-sync)
  { id: "top-gate-sync-1", chapterId: "chap-gate-sync", name: "Critical Section, Mutex & Peterson's Solution", importance: "HIGH" },
  { id: "top-gate-sync-2", chapterId: "chap-gate-sync", name: "Counting Semaphores & Producer-Consumer", importance: "HIGH" },
  { id: "top-gate-sync-3", chapterId: "chap-gate-sync", name: "Deadlock Prevention & Banker's Algorithm", importance: "HIGH" }
];
