import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import z from 'zod';

const projectsDir = 'projects';
const outputDir = 'output';

// Define the schema for a project configuration
const Project = z.object({
  name: z.string(),
  build: z.object({
    command: z.string(),
    output: z.string()
  })
});

type Project = z.infer<typeof Project>;

type ProjectWithDir = Project & { dir: string };

function loadProjects(): ProjectWithDir[] {
  const projectDirs = fs.readdirSync(projectsDir).filter(dir =>
    fs.statSync(path.join(projectsDir, dir)).isDirectory()
  );
  const projectFiles = projectDirs
    .map(dir => ({ dir, file: path.join(dir, 'docs-config.json') }))
    .filter(({ file }) => fs.existsSync(path.join(projectsDir, file)));
  
  return projectFiles.map(({ dir, file }) => {
    const content = fs.readFileSync(path.join(projectsDir, file), 'utf-8');
    const parsed = Project.safeParse(JSON.parse(content));
    if (!parsed.success) {
      throw new Error(`Invalid project configuration in ${file}: ${parsed.error}`);
    }
    return { ...parsed.data, dir };
  });
}

function copyDir(src: string, dest: string) {
  if (!fs.existsSync(src)) {
    throw new Error(`Source directory does not exist: ${src}`);
  }
  // Recursively copy directory (simple implementation)
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function buildProjects() {
  const projects = loadProjects();

  // Ensure outputDir exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
  }

  projects.forEach(project => {
    console.log(`Building project: ${project.name}`);
    console.log(`Project directory: ${project.dir}`);

    const projectPath = path.join(projectsDir, project.dir);

    try {
      // Run the build command in the project's directory
      execSync(project.build.command, { cwd: projectPath, stdio: 'inherit' });

      // Copy the build output to the global output directory under project.name
      const srcOutput = path.join(projectPath, project.build.output);
      const destOutput = path.join(outputDir, project.name);

      copyDir(srcOutput, destOutput);

      console.log(`Copied build output to: ${destOutput}`);
    } catch (error) {
      console.error(`Failed to build project ${project.name}:`, error);
    }

    console.log('-----------------------------');
  });
}

buildProjects();
