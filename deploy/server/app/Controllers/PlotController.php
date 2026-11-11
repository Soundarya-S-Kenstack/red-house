<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\ProjectRepository;
use App\Services\PlotService;

class PlotController
{
    private PlotService $service;
    private ProjectRepository $projects;

    public function __construct()
    {
        $this->service = new PlotService();
        $this->projects = new ProjectRepository();
    }

    public function indexBySlug(Request $request): array
    {
        $slug = (string) $request->param('slug');
        return ['data' => $this->service->listForProjectSlug($slug)];
    }

    public function store(Request $request): array
    {
        $projectId = (int) $request->param('id');
        $project = $this->requireProject($projectId);
        $this->assertOwner($request, $project);
        return $this->service->create($projectId, (int) $request->userId, $request->all());
    }

    public function update(Request $request): array
    {
        $plotId = (int) $request->param('id');
        $project = $this->service->findProjectForPlot($plotId);
        if (!$project) {
            throw new ApiException('Plot not found', 404);
        }
        $this->assertOwner($request, $project);
        return $this->service->update($plotId, (int) $request->userId, $request->all());
    }

    public function setStatus(Request $request): array
    {
        $plotId = (int) $request->param('id');
        $project = $this->service->findProjectForPlot($plotId);
        if (!$project) {
            throw new ApiException('Plot not found', 404);
        }
        $this->assertOwner($request, $project);
        $status = (string) ($request->input('status') ?? '');
        return $this->service->setStatus($plotId, (int) $request->userId, $status);
    }

    public function destroy(Request $request): array
    {
        $plotId = (int) $request->param('id');
        $project = $this->service->findProjectForPlot($plotId);
        if (!$project) {
            throw new ApiException('Plot not found', 404);
        }
        $this->assertOwner($request, $project);
        $this->service->delete($plotId);
        return ['deleted' => true];
    }

    private function requireProject(int $id): array
    {
        $row = $this->projects->find($id);
        if (!$row) {
            throw new ApiException('Project not found', 404);
        }
        return $row;
    }

    private function assertOwner(Request $request, array $project): void
    {
        if ($request->userRole === 'super_admin') {
            return;
        }
        if ((int) $project['user_id'] === (int) $request->userId) {
            return;
        }
        throw new ApiException('You do not have permission to modify plots for this project', 403);
    }
}
