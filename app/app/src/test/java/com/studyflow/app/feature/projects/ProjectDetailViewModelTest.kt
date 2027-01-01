package com.studyflow.app.feature.projects

import com.studyflow.app.core.network.EmptyEnvelope
import com.studyflow.app.core.network.Envelope
import com.studyflow.app.data.model.ProjectStatus
import com.studyflow.app.data.remote.CreateProjectRequest
import com.studyflow.app.data.remote.CreateTaskRequest
import com.studyflow.app.data.remote.ProjectDto
import com.studyflow.app.data.remote.ProjectPageDto
import com.studyflow.app.data.remote.ProjectsApi
import com.studyflow.app.data.remote.StageBulkDto
import com.studyflow.app.data.remote.StageBulkRequest
import com.studyflow.app.data.remote.StageDto
import com.studyflow.app.data.remote.StageRequest
import com.studyflow.app.data.remote.TaskDto
import com.studyflow.app.data.remote.TaskPageDto
import com.studyflow.app.data.remote.TasksApi
import com.studyflow.app.data.remote.UpdateProjectRequest
import com.studyflow.app.data.remote.UpdateTaskRequest
import com.studyflow.app.data.remote.VersionDto
import com.studyflow.app.data.remote.VersionRequest
import com.studyflow.app.data.repository.ProjectsRepository
import com.studyflow.app.data.repository.TasksRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ProjectDetailViewModelTest {

    private val dispatcher = StandardTestDispatcher()

    private class FakeProjectsApi : ProjectsApi {
        var status = "WAITING"
        var failUpdate = false
        var updateCalls = 0
        var lastRequest: UpdateProjectRequest? = null

        override suspend fun details(id: String): Envelope<ProjectDto> = Envelope(data = dto())

        override suspend fun update(id: String, body: UpdateProjectRequest): Envelope<ProjectDto> {
            updateCalls += 1
            lastRequest = body
            if (failUpdate) throw RuntimeException("falha")
            status = body.status ?: status
            return Envelope(data = dto())
        }

        private fun dto() = ProjectDto(
            id = "project-1",
            title = "TCC",
            status = status,
            progress = 0,
            advisor = "Prof. Silva",
        )

        override suspend fun list(page: Int, size: Int): Envelope<ProjectPageDto> = error("não usado")
        override suspend fun create(body: CreateProjectRequest): Envelope<ProjectDto> = error("não usado")
        override suspend fun delete(id: String): EmptyEnvelope = error("não usado")
        override suspend fun createStage(body: StageRequest): Envelope<StageDto> = error("não usado")
        override suspend fun createStages(body: StageBulkRequest): Envelope<StageBulkDto> = error("não usado")
        override suspend fun updateStage(id: String, body: StageRequest): Envelope<StageDto> = error("não usado")
        override suspend fun createVersion(body: VersionRequest): Envelope<VersionDto> = error("não usado")
        override suspend fun updateVersion(id: String, body: VersionRequest): Envelope<VersionDto> = error("não usado")
    }

    private class FakeTasksApi : TasksApi {
        override suspend fun list(
            page: Int,
            size: Int,
            start: String?,
            end: String?,
            projectId: String?,
            stageId: String?,
        ): Envelope<TaskPageDto> = Envelope(data = TaskPageDto(total = 0, page = 0, size = size, items = emptyList()))

        override suspend fun create(body: CreateTaskRequest): Envelope<TaskDto> = error("não usado")
        override suspend fun update(id: String, body: UpdateTaskRequest): Envelope<TaskDto> = error("não usado")
        override suspend fun delete(id: String): EmptyEnvelope = error("não usado")
    }

    private fun viewModel(api: FakeProjectsApi) = ProjectDetailViewModel(
        projectId = "project-1",
        projectsRepository = ProjectsRepository(api),
        tasksRepository = TasksRepository(FakeTasksApi()),
    )

    @Before
    fun setUp() {
        Dispatchers.setMain(dispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `setProjectStatus saves the chosen status and updates details`() = runTest(dispatcher) {
        val api = FakeProjectsApi()
        val vm = viewModel(api)
        advanceUntilIdle()

        vm.setProjectStatus(ProjectStatus.WORKING)
        advanceUntilIdle()

        assertEquals("WORKING", api.lastRequest?.status)
        assertEquals("TCC", api.lastRequest?.title)
        assertEquals("Prof. Silva", api.lastRequest?.advisor)
        assertEquals(ProjectStatus.WORKING, vm.state.value.details?.project?.status)
        assertNull(vm.state.value.errorKey)
        assertFalse(vm.state.value.savingProject)
    }

    @Test
    fun `setProjectStatus with current status does not call the API`() = runTest(dispatcher) {
        val api = FakeProjectsApi()
        val vm = viewModel(api)
        advanceUntilIdle()

        vm.setProjectStatus(ProjectStatus.WAITING)
        advanceUntilIdle()

        assertEquals(0, api.updateCalls)
    }

    @Test
    fun `failed setProjectStatus keeps status and exposes error`() = runTest(dispatcher) {
        val api = FakeProjectsApi().apply { failUpdate = true }
        val vm = viewModel(api)
        advanceUntilIdle()

        vm.setProjectStatus(ProjectStatus.DONE)
        advanceUntilIdle()

        assertEquals("projectUpdateFailed", vm.state.value.errorKey)
        assertEquals(ProjectStatus.WAITING, vm.state.value.details?.project?.status)
        assertFalse(vm.state.value.savingProject)
    }
}
